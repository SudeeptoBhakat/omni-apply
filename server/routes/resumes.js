const router = require('express').Router();
const auth = require('../middleware/auth');
const Resume = require('../models/Resume');
const { renderPdf } = require('../services/pdf');

router.use(auth);

const mine = (req) => ({ _id: req.params.id, user: req.userId });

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
