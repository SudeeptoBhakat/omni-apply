const router = require('express').Router();
const { Target, Application } = require('../models/Application');
const Resume = require('../models/Resume');
const User = require('../models/User');
const { scanTarget } = require('../services/scraper');
const { extractKeywords, tailorResume } = require('../services/ai');
const { findInvented } = require('../services/guard');
const { summarizeChanges } = require('../services/coverage');
const { applyToJob } = require('../services/applier');
const { logActivity } = require('../services/activity');

const jobPopulate = {
  path: 'job',
  populate: { path: 'target', select: 'company recruiterEmail' },
};

const jobLabel = (job) => {
  const role = job?.title || 'Application';
  const company = job?.target?.company;
  return company ? `"${role}" at ${company}` : `"${role}"`;
};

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
    await logActivity(req, {
      userId: target.user,
      action: 'agent.scan',
      summary: `Agent scanned "${target.company}" — ${jobs.length} job(s) found`,
      meta: {
        targetId: String(target._id),
        company: target.company,
        found: jobs.length,
      },
    });
    res.json({ found: jobs.length, applications: apps.map((a) => a._id) });
  } catch (err) {
    next(err);
  }
});

router.post('/process/:applicationId', async (req, res, next) => {
  try {
    const app = await Application.findById(req.params.applicationId).populate(
      jobPopulate
    );
    if (!app) return res.status(404).json({ error: 'Application not found' });

    const user = await User.findById(app.user);
    if (!user || user.autoApplyMode === 'off') {
      await logActivity(req, {
        userId: app.user,
        action: 'agent.process',
        summary: `Agent skipped ${jobLabel(app.job)} (agent mode off)`,
        meta: {
          applicationId: String(app._id),
          status: app.status,
          skipped: true,
          reason: 'agent_off',
        },
      });
      return res.json({ status: app.status, skipped: true });
    }

    const base = await Resume.findOne({ user: app.user, isBase: true }).lean();
    if (!base) {
      await setStatus(app, 'NEEDS_REVIEW', 'No base resume');
      await logActivity(req, {
        userId: app.user,
        action: 'agent.process',
        summary: `Agent could not tailor ${jobLabel(app.job)}: no base resume`,
        meta: {
          applicationId: String(app._id),
          status: app.status,
          note: app.note,
        },
      });
      return res.json({ status: app.status });
    }

    const keywords = await extractKeywords(app.job.description);
    const draft = await tailorResume(sanitize(base), app.job.description, keywords);
    const invented = findInvented(base, draft);

    if (invented.length) {
      app.keywords = keywords;
      await setStatus(app, 'NEEDS_REVIEW', 'Rejected edits: ' + invented.join(', '));
      await logActivity(req, {
        userId: app.user,
        action: 'agent.process',
        summary: `Agent flagged unsupported edits while tailoring ${jobLabel(app.job)}`,
        meta: {
          applicationId: String(app._id),
          status: app.status,
          invented: invented.slice(0, 15),
        },
      });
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
    await logActivity(req, {
      userId: app.user,
      action: 'agent.process',
      summary: `Agent tailored resume for ${jobLabel(app.job)}`,
      meta: {
        applicationId: String(app._id),
        status: app.status,
        resumeId: String(tailored._id),
        changes: app.changes.length,
      },
    });
    res.json({ status: app.status });
  } catch (err) {
    next(err);
  }
});

router.get('/queue', async (req, res, next) => {
  try {
    const queue = await Application.find({ status: 'TAILORED' })
      .sort({ createdAt: 1, _id: 1 })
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
      .populate(jobPopulate)
      .populate('resume');
    if (!app) return res.status(404).json({ error: 'Application not found' });

    // Never submit the same application twice
    if (app.status === 'APPLIED') {
      await logActivity(req, {
        userId: app.user,
        action: 'agent.apply',
        summary: `Agent skipped duplicate submission for ${jobLabel(app.job)}`,
        meta: {
          applicationId: String(app._id),
          status: app.status,
          skipped: true,
          reason: 'already_applied',
        },
      });
      return res.json({ status: app.status, skipped: true });
    }

    const user = await User.findById(app.user);
    const approvedManual =
      app.status === 'PENDING_APPROVAL' && req.body && req.body.approved === true;
    const isAutonomous =
      app.status === 'TAILORED' && user && user.autoApplyMode === 'autonomous';

    if (!approvedManual && !isAutonomous) {
      await logActivity(req, {
        userId: app.user,
        action: 'agent.apply',
        summary: `Agent skipped submission for ${jobLabel(app.job)} (not approved for auto-submit)`,
        meta: {
          applicationId: String(app._id),
          status: app.status,
          skipped: true,
          reason: 'not_approved',
        },
      });
      return res.json({ status: app.status, skipped: true });
    }

    const result = await applyToJob(app.job, app.resume);
    await setStatus(app, result.status, result.note);
    await logActivity(req, {
      userId: app.user,
      action: 'agent.apply',
      summary:
        app.status === 'APPLIED'
          ? `Agent submitted application for ${jobLabel(app.job)}`
          : `Agent attempted submission for ${jobLabel(app.job)} — ${app.status}`,
      meta: {
        applicationId: String(app._id),
        status: app.status,
        note: app.note || '',
        skipped: false,
      },
    });
    res.json({ status: app.status, note: app.note });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
