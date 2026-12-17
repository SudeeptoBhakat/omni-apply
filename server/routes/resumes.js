const router = require('express').Router();
const auth = require('../middleware/auth');
const Resume = require('../models/Resume');
const { renderPdf } = require('../services/pdf');
const { logActivity } = require('../services/activity');

router.use(auth);

const mine = (req) => ({ _id: req.params.id, user: req.userId });
const resumeLabel = (doc) => `"${doc.title || 'Untitled resume'}"`;
const objectId = (value) => String(value || '');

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
