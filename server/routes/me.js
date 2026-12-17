const router = require('express').Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Resume = require('../models/Resume');
const Activity = require('../models/Activity');
const { Target, Job, Application } = require('../models/Application');
const { logActivity } = require('../services/activity');

const VALID_MODES = ['off', 'manual', 'autonomous'];

router.use(auth);

const profileResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  autoApplyMode: user.autoApplyMode,
  role: user.role === 'admin' ? 'admin' : 'user',
  createdAt: user.createdAt,
});

router.get('/', async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(profileResponse(user));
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

    const changed = Object.keys(update);
    let summary = 'Updated profile';
    if (update.name !== undefined && update.autoApplyMode !== undefined) {
      summary = `Updated name and agent mode to ${update.autoApplyMode}`;
    } else if (update.autoApplyMode !== undefined) {
      summary = `Changed agent mode to ${update.autoApplyMode}`;
    } else if (update.name !== undefined) {
      summary = `Updated display name to "${user.name}"`;
    }
    if (changed.length) {
      await logActivity(req, {
        action: 'profile.update',
        summary,
        meta: {
          changed,
          ...(update.autoApplyMode !== undefined
            ? { autoApplyMode: user.autoApplyMode }
            : {}),
        },
      });
    }

    res.json(profileResponse(user));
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
      Activity.deleteMany({ user: req.userId }),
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
