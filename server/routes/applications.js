const router = require('express').Router();
const auth = require('../middleware/auth');
const Resume = require('../models/Resume');
const { Application } = require('../models/Application');
const { applyToJob } = require('../services/applier');
const { extractKeywords, tailorResume } = require('../services/ai');
const { findInvented } = require('../services/guard');
const { coverage, resumeToText, summarizeChanges } = require('../services/coverage');

router.use(auth);

const sanitize = ({
  _id,
  user,
  createdAt,
  updatedAt,
  __v,
  isBase,
  tailoredFor,
  ...rest
}) => rest;

function setStatus(app, status, note) {
  app.status = status;
  if (note !== undefined) app.note = note;
  app.history.push({ status });
  return app.save();
}

router.get('/', async (req, res, next) => {
  try {
    const apps = await Application.find({ user: req.userId })
      .populate({
        path: 'job',
        populate: { path: 'target', select: 'company logoUrl recruiterEmail' },
      })
      .populate('resume', 'title')
      .sort('-updatedAt');

    res.json(
      apps.map((a) => ({
        _id: a._id,
        company: a.job?.target?.company || '-',
        logoUrl: a.job?.target?.logoUrl || '',
        role: a.job?.title || '-',
        jobUrl: a.job?.url || '',
        recruiterEmail: a.job?.recruiterEmail || a.job?.target?.recruiterEmail || '',
        resumeId: a.resume?._id || null,
        resumeTitle: a.resume?.title || '-',
        status: a.status,
        note: a.note,
        keywords: a.keywords || [],
        changes: a.changes || [],
        updatedAt: a.updatedAt,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const app = await Application.findOne({ _id: req.params.id, user: req.userId })
      .populate({
        path: 'job',
        populate: { path: 'target', select: 'company logoUrl recruiterEmail' },
      })
      .populate('resume');
    if (!app) return res.status(404).json({ error: 'Application not found' });

    const cov = app.resume
      ? coverage(app.keywords || [], resumeToText(app.resume))
      : { score: 0, matched: [], missing: app.keywords || [] };

    res.json({
      _id: app._id,
      status: app.status,
      note: app.note,
      keywords: app.keywords || [],
      changes: app.changes || [],
      coverage: cov,
      history: [...(app.history || [])].sort(
        (a, b) => new Date(b.at) - new Date(a.at)
      ),
      job: app.job,
      resume: app.resume,
      updatedAt: app.updatedAt,
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ error: 'Application not found' });
    }
    next(err);
  }
});

router.post('/:id/tailor', async (req, res, next) => {
  try {
    const app = await Application.findOne({
      _id: req.params.id,
      user: req.userId,
    }).populate('job');
    if (!app) return res.status(404).json({ error: 'Application not found' });
    if (app.status === 'APPLIED') {
      return res.status(409).json({ error: 'Already applied' });
    }

    const base = await Resume.findOne({ user: req.userId, isBase: true }).lean();
    if (!base) {
      await setStatus(app, 'NEEDS_REVIEW', 'No base resume');
      return res.json({ status: app.status, note: app.note });
    }

    const keywords = await extractKeywords(app.job.description);
    const draft = await tailorResume(sanitize(base), app.job.description, keywords);
    const invented = findInvented(base, draft);

    if (invented.length) {
      app.keywords = keywords;
      await setStatus(app, 'NEEDS_REVIEW', 'Rejected edits: ' + invented.join(', '));
      return res.json({ status: app.status, note: app.note, invented });
    }

    const tailored = await Resume.create({
      ...draft,
      user: req.userId,
      isBase: false,
      template: base.template,
      title: `${base.title} - ${app.job.title}`.slice(0, 80),
      tailoredFor: { job: app.job._id },
    });

    app.resume = tailored._id;
    app.keywords = keywords;
    app.changes = summarizeChanges(base, draft);
    await setStatus(app, 'PENDING_APPROVAL', '');
    res.json({ status: app.status, resumeId: tailored._id });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve', async (req, res, next) => {
  try {
    const app = await Application.findOne({ _id: req.params.id, user: req.userId })
      .populate('job')
      .populate('resume');
    if (!app) return res.status(404).json({ error: 'Application not found' });
    if (app.status === 'APPLIED') {
      return res.status(409).json({ error: 'Already applied' });
    }
    if (!['PENDING_APPROVAL', 'TAILORED'].includes(app.status)) {
      return res.status(409).json({ error: 'Nothing to approve' });
    }
    if (!app.resume) {
      await setStatus(app, 'NEEDS_REVIEW', 'No tailored resume attached');
      return res.json({ status: app.status, note: app.note });
    }

    const result = await applyToJob(app.job, app.resume);
    await setStatus(app, result.status, result.note);
    res.json({ status: app.status, note: app.note });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
