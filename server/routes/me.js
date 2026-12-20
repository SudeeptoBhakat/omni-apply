const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/auth');
const User = require('../models/User');
const Resume = require('../models/Resume');
const Activity = require('../models/Activity');
const { Target, Job, Application } = require('../models/Application');
const { logActivity } = require('../services/activity');
const {
  createResetToken,
  buildResetUrl,
  sendPasswordResetEmail,
} = require('../services/passwordReset');

const VALID_MODES = ['off', 'manual', 'autonomous'];
const USER_PRIVATE_FIELDS = '-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt';

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset requests. Please try again later.' },
});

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
    const user = await User.findById(req.userId).select(USER_PRIVATE_FIELDS);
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
    }).select(USER_PRIVATE_FIELDS);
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

router.post('/forgot-password', resetLimiter, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { rawToken, tokenHash, expiresAt } = createResetToken();
    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpiresAt = expiresAt;
    await user.save();

    const resetUrl = buildResetUrl(rawToken);
    let delivery;
    try {
      delivery = await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
      });
    } catch (err) {
      user.resetPasswordTokenHash = null;
      user.resetPasswordExpiresAt = null;
      await user.save().catch(() => {});
      console.error('Password reset email failed:', err.message);
      return res.status(502).json({
        error: 'Failed to send password reset email. Please try again later.',
      });
    }

    await logActivity(req, {
      action: 'auth.password_reset_requested',
      summary: 'Requested a password reset from profile',
      meta: { source: 'profile', delivered: delivery.delivered },
    });

    const message = delivery.delivered
      ? `Password reset link sent to ${user.email}.`
      : `Password reset request created for ${user.email}. Email delivery is not configured on this server; check the server logs for the reset link or configure RESEND_API_KEY.`;

    res.json({
      ok: true,
      delivered: delivery.delivered,
      email: user.email,
      expiresAt,
      message,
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
