const router = require('express').Router();
const auth = require('../middleware/auth');
const { Target, Job, Application } = require('../models/Application');
const { assertSafeUrl, deriveLogoUrl } = require('../services/ssrf');
const { scanTarget } = require('../services/scraper');

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const targets = await Target.find({ user: req.userId }).sort('-_id');
    res.json(targets);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { company, careersUrl, recruiterEmail, logoUrl } = req.body || {};
    if (!company || !careersUrl) {
      return res
        .status(400)
        .json({ error: 'Company and a valid http(s) URL are required' });
    }
    await assertSafeUrl(careersUrl);
    const doc = await Target.create({
      user: req.userId,
      company: String(company).trim(),
      careersUrl: String(careersUrl).trim(),
      recruiterEmail: String(recruiterEmail || '').trim().toLowerCase(),
      logoUrl: String(logoUrl || '').trim() || deriveLogoUrl(careersUrl),
    });
    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/scan', async (req, res, next) => {
  try {
    const target = await Target.findOne({ _id: req.params.id, user: req.userId });
    if (!target) return res.status(404).json({ error: 'Target not found' });
    const jobs = await scanTarget(target);
    for (const job of jobs) {
      await Application.create({
        user: req.userId,
        job: job._id,
        status: 'DISCOVERED',
        history: [{ status: 'DISCOVERED' }],
      });
    }
    res.json({ found: jobs.length, jobs });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const out = await Target.deleteOne({ _id: req.params.id, user: req.userId });
    if (!out.deletedCount) return res.status(404).json({ error: 'Target not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
