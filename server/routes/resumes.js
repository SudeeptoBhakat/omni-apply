const path = require('path');
const router = require('express').Router();
const multer = require('multer');
const auth = require('../middleware/auth');
const Resume = require('../models/Resume');
const { renderPdf } = require('../services/pdf');
const { logActivity } = require('../services/activity');
const {
  SUPPORTED_EXTENSIONS,
  parseResumeFile,
  summarize,
} = require('../services/resumeImport');

router.use(auth);

const mine = (req) => ({ _id: req.params.id, user: req.userId });
const resumeLabel = (doc) => `"${doc.title || 'Untitled resume'}"`;
const objectId = (value) => String(value || '');
const safeFileName = (name) => path.basename(String(name || 'resume')).slice(0, 200);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter(req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      const err = new Error(
        'Unsupported file type. Upload a PDF, DOCX, TXT or MD resume.'
      );
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

function uploadSingle(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res
          .status(413)
          .json({ error: 'Resume file is too large. Maximum size is 4 MB.' });
      }
      return res.status(400).json({ error: err.message || 'Upload failed' });
    }
    if (err.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  });
}

router.get('/', async (req, res, next) => {
  try {
    const list = await Resume.find({
      user: req.userId,
      'tailoredFor.job': { $exists: false },
    }).sort('-updatedAt');
    res.json(list);
  } catch (err) {
    next(err);
  }
});

router.post('/import', uploadSingle, async (req, res, next) => {
  try {
    if (!req.file) {
      return res
        .status(400)
        .json({ error: 'Upload a resume file (PDF, DOCX, TXT or MD).' });
    }
    const fileName = safeFileName(req.file.originalname);
    const { resume, textLength } = await parseResumeFile(req.file);
    const summary = summarize(resume);
    await logActivity(req, {
      action: 'resume.import',
      summary: `Imported resume fields from "${fileName}"`,
      meta: {
        fileName,
        characters: textLength,
        ...summary,
      },
    });
    res.json({ resume, fileName, characters: textLength, summary });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await Resume.findOne(mine(req));
    if (!doc) return res.status(404).json({ error: 'Resume not found' });
    res.json(doc);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ error: 'Resume not found' });
    }
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { user, isBase, tailoredFor, _id, ...data } = req.body || {};
    const count = await Resume.countDocuments({ user: req.userId });
    const doc = await Resume.create({
      ...data,
      user: req.userId,
      isBase: count === 0,
    });
    await logActivity(req, {
      action: 'resume.create',
      summary: `Created resume ${resumeLabel(doc)}${doc.isBase ? ' (base resume)' : ''}`,
      meta: {
        resumeId: objectId(doc._id),
        title: doc.title,
        template: doc.template,
        isBase: Boolean(doc.isBase),
      },
    });
    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { user, isBase, tailoredFor, _id, createdAt, updatedAt, ...data } =
      req.body || {};
    const doc = await Resume.findOneAndUpdate(mine(req), data, {
      new: true,
      runValidators: true,
    });
    if (!doc) return res.status(404).json({ error: 'Resume not found' });
    await logActivity(req, {
      action: 'resume.update',
      summary: `Updated resume ${resumeLabel(doc)}`,
      meta: {
        resumeId: objectId(doc._id),
        title: doc.title,
        template: doc.template,
      },
    });
    res.json(doc);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ error: 'Resume not found' });
    }
    next(err);
  }
});

router.get('/:id/pdf', async (req, res, next) => {
  try {
    const doc = await Resume.findOne(mine(req));
    if (!doc) return res.status(404).json({ error: 'Resume not found' });
    const pdf = await renderPdf(doc);
    await logActivity(req, {
      action: 'resume.pdf',
      summary: `Downloaded PDF for resume ${resumeLabel(doc)}`,
      meta: { resumeId: objectId(doc._id), title: doc.title },
    });
    const safeName = (doc.basics?.name || 'resume')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeName || 'resume'}.pdf"`,
    });
    res.send(pdf);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ error: 'Resume not found' });
    }
    next(err);
  }
});

module.exports = router;
