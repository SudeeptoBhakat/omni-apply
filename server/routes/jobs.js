const router = require('express').Router();
const auth = require('../middleware/auth');
const { Target, Job, Application } = require('../models/Application');
const { searchPublicPortals } = require('../services/jobPortals');
const { assertSafeUrl, deriveLogoUrl } = require('../services/ssrf');
const { logActivity } = require('../services/activity');

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const targets = await Target.find({ user: req.userId });
    const targetMap = new Map(targets.map((t) => [String(t._id), t]));
    const jobs = await Job.find({ target: { $in: targets.map((t) => t._id) } }).sort(
      '-foundAt'
    );
    const apps = await Application.find({
      user: req.userId,
      job: { $in: jobs.map((j) => j._id) },
    });
    const appByJob = new Map(apps.map((a) => [String(a.job), a]));

    res.json(
      jobs.map((j) => {
        const t = targetMap.get(String(j.target));
        const app = appByJob.get(String(j._id));
        return {
          _id: j._id,
          title: j.title,
          url: j.url,
          description: j.description,
          recruiterEmail: j.recruiterEmail || t?.recruiterEmail || '',
          foundAt: j.foundAt,
          company: t?.company || '-',
          logoUrl: t?.logoUrl || '',
          applicationId: app?._id || null,
          status: app?.status || 'DISCOVERED',
        };
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get('/portals', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const results = await searchPublicPortals(q);
    await logActivity(req, {
      action: 'job.search',
      summary: q
        ? `Searched public job portals for "${q}" — ${results.length} result(s)`
        : `Browsed public job portals — ${results.length} result(s)`,
      meta: { query: q, results: results.length },
    });
    res.json(results);
  } catch (err) {
    next(err);
  }
});

router.post('/import', async (req, res, next) => {
  try {
    const { title, company, url, description, logoUrl, recruiterEmail } =
      req.body || {};
    if (!title || !company || !url) {
      return res.status(400).json({ error: 'Title, company and url are required' });
    }
    await assertSafeUrl(url);

    let target = await Target.findOne({
      user: req.userId,
      company: String(company).trim(),
    });
    if (!target) {
      const origin = new URL(url).origin;
      target = await Target.create({
        user: req.userId,
        company: String(company).trim(),
        careersUrl: origin,
        logoUrl: String(logoUrl || '').trim() || deriveLogoUrl(url),
        recruiterEmail: String(recruiterEmail || '').trim().toLowerCase(),
      });
    }

    let job = await Job.findOne({ target: target._id, url: String(url).trim() });
    let created = false;
    if (!job) {
      job = await Job.create({
        target: target._id,
        title: String(title).trim(),
        url: String(url).trim(),
        description: String(description || '').slice(0, 8000),
        recruiterEmail: String(recruiterEmail || '').trim().toLowerCase(),
      });
      await Application.create({
        user: req.userId,
        job: job._id,
        status: 'DISCOVERED',
        history: [{ status: 'DISCOVERED' }],
      });
      created = true;
    }
    await logActivity(req, {
      action: 'job.import',
      summary: created
        ? `Tracked job "${job.title}" at ${target.company}`
        : `Opened already-tracked job "${job.title}" at ${target.company}`,
      meta: {
        jobId: String(job._id),
        company: target.company,
        title: job.title,
        newJob: created,
      },
    });
    res.status(201).json(job);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
