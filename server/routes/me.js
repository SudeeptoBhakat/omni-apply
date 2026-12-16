const router = require('express').Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Resume = require('../models/Resume');
const { Target, Job, Application } = require('../models/Application');

const VALID_MODES = ['off', 'manual', 'autonomous'];

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({
      id: user._id,
      name: user.name,
      email: user.email,
      autoApplyMode: user.autoApplyMode,
      createdAt: user.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const { name, autoApplyMode } = req.body || {};
    const update = {};
    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) return res.status(400).json({ error: 'Name cannot be empty' });
      update.name = trimmed;
    }
    if (autoApplyMode !== undefined) {
      if (!VALID_MODES.includes(autoApplyMode)) {
        return res.status(400).json({ error: 'Invalid autoApplyMode' });
      }
      update.autoApplyMode = autoApplyMode;
    }
    const user = await User.findByIdAndUpdate(req.userId, update, {
      new: true,
      runValidators: true,
    }).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({
      id: user._id,
      name: user.name,
      email: user.email,
      autoApplyMode: user.autoApplyMode,
      createdAt: user.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    const targets = await Target.find({ user: req.userId }).select('_id');
    const targetIds = targets.map((t) => t._id);
    await Promise.all([
      Application.deleteMany({ user: req.userId }),
      Resume.deleteMany({ user: req.userId }),
      Job.deleteMany({ target: { $in: targetIds } }),
      Target.deleteMany({ user: req.userId }),
      User.deleteOne({ _id: req.userId }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
