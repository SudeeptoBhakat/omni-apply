const router = require('express').Router();
const { Target, Application } = require('../models/Application');
const Resume = require('../models/Resume');
const User = require('../models/User');
const { scanTarget } = require('../services/scraper');
const { extractKeywords, tailorResume } = require('../services/ai');
const { findInvented } = require('../services/guard');
const { summarizeChanges } = require('../services/coverage');
const { applyToJob } = require('../services/applier');

router.use((req, res, next) => {
  if (!process.env.AGENT_KEY || req.headers['x-agent-key'] !== process.env.AGENT_KEY) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
});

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

router.get('/targets', async (req, res, next) => {
  try {
    const active = await User.find({ autoApplyMode: { $ne: 'off' } }).select('_id');
    const targets = await Target.find({ user: { $in: active.map((u) => u._id) } });
    res.json(targets);
  } catch (err) {
    next(err);
  }
});

router.post('/scan/:targetId', async (req, res, next) => {
  try {
    const target = await Target.findById(req.params.targetId);
    if (!target) return res.status(404).json({ error: 'Target not found' });
    const jobs = await scanTarget(target);
    const apps = await Promise.all(
      jobs.map((job) =>
        Application.create({
          user: target.user,
          job: job._id,
          status: 'DISCOVERED',
          history: [{ status: 'DISCOVERED' }],
        })
      )
    );
    res.json({ found: jobs.length, applications: apps.map((a) => a._id) });
  } catch (err) {
    next(err);
  }
});

router.post('/process/:applicationId', async (req, res, next) => {
  try {
    const app = await Application.findById(req.params.applicationId).populate('job');
    if (!app) return res.status(404).json({ error: 'Application not found' });

    const user = await User.findById(app.user);
    if (!user || user.autoApplyMode === 'off') {
      return res.json({ status: app.status, skipped: true });
    }

    const base = await Resume.findOne({ user: app.user, isBase: true }).lean();
    if (!base) {
      await setStatus(app, 'NEEDS_REVIEW', 'No base resume');
      return res.json({ status: app.status });
    }

    const keywords = await extractKeywords(app.job.description);
    const draft = await tailorResume(sanitize(base), app.job.description, keywords);
    const invented = findInvented(base, draft);

    if (invented.length) {
      app.keywords = keywords;
      await setStatus(app, 'NEEDS_REVIEW', 'Rejected edits: ' + invented.join(', '));
      return res.json({ status: app.status });
    }

    const tailored = await Resume.create({
      ...draft,
      user: app.user,
      isBase: false,
      template: base.template,
      title: `${base.title} - ${app.job.title}`.slice(0, 80),
      tailoredFor: { job: app.job._id },
    });

    app.resume = tailored._id;
    app.keywords = keywords;
    app.changes = summarizeChanges(base, draft);
    await setStatus(
      app,
      user.autoApplyMode === 'autonomous' ? 'TAILORED' : 'PENDING_APPROVAL',
      ''
    );
    res.json({ status: app.status });
  } catch (err) {
    next(err);
  }
});

router.get('/queue', async (req, res, next) => {
  try {
    const queue = await Application.find({ status: 'TAILORED' })
      .select('_id')
      .limit(10);
    res.json(queue);
  } catch (err) {
    next(err);
  }
});

router.post('/apply/:applicationId', async (req, res, next) => {
  try {
    const app = await Application.findById(req.params.applicationId)
      .populate('job')
      .populate('resume');
    if (!app) return res.status(404).json({ error: 'Application not found' });

    // Never submit the same application twice
    if (app.status === 'APPLIED') {
      return res.json({ status: app.status, skipped: true });
    }

    const user = await User.findById(app.user);
    const approvedManual =
      app.status === 'PENDING_APPROVAL' && req.body && req.body.approved === true;
    const isAutonomous =
      app.status === 'TAILORED' && user && user.autoApplyMode === 'autonomous';

    if (!approvedManual && !isAutonomous) {
      return res.json({ status: app.status, skipped: true });
    }

    const result = await applyToJob(app.job, app.resume);
    await setStatus(app, result.status, result.note);
    res.json({ status: app.status, note: result.note });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
