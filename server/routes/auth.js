const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { logActivity } = require('../services/activity');
const {
  createResetToken,
  hashResetToken,
  buildResetUrl,
  sendPasswordResetEmail,
} = require('../services/passwordReset');

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset requests. Please try again later.' },
});

const sign = (user) =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  autoApplyMode: user.autoApplyMode,
  role: user.role === 'admin' ? 'admin' : 'user',
});

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password || String(password).length < 8) {
      return res.status(400).json({
        error: 'Name, email and a password of 8+ characters are required',
      });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
    });
    await logActivity(req, {
      userId: user._id,
      action: 'auth.register',
      summary: 'Registered a new account',
      meta: { email: normalizedEmail },
    });
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    const ok = user && (await bcrypt.compare(String(password || ''), user.passwordHash));
    if (!ok) {
      if (user) {
        await logActivity(req, {
          userId: user._id,
          action: 'auth.login_failed',
          summary: 'Failed sign-in attempt',
        });
      }
      return res.status(401).json({ error: 'Wrong email or password' });
    }
    await logActivity(req, {
      userId: user._id,
      action: 'auth.login',
      summary: 'Signed in',
    });
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', resetLimiter, async (req, res, next) => {
  try {
    const rawEmail = String((req.body || {}).email || '').trim().toLowerCase();
    if (!rawEmail || !rawEmail.includes('@')) {
      return res.status(400).json({ error: 'A valid email address is required' });
    }

    const genericMessage =
      'If an account exists for that email, a password reset link has been sent.';
    const user = await User.findOne({ email: rawEmail });
    if (!user) {
      return res.json({ ok: true, message: genericMessage });
    }

    const { rawToken, tokenHash, expiresAt } = createResetToken();
    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpiresAt = expiresAt;
    await user.save();

    const resetUrl = buildResetUrl(rawToken);
    try {
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
      });
    } catch (err) {
      user.resetPasswordTokenHash = null;
      user.resetPasswordExpiresAt = null;
      await user.save().catch(() => {});
      console.error('Password reset email failed:', err.message);
      return res.json({ ok: true, message: genericMessage });
    }

    await logActivity(req, {
      userId: user._id,
      action: 'auth.password_reset_requested',
      summary: 'Requested a password reset',
      meta: { source: 'login' },
    });

    res.json({ ok: true, message: genericMessage });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', resetLimiter, async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    const rawToken = typeof token === 'string' ? token.trim() : '';
    if (!rawToken) {
      return res.status(400).json({ error: 'Reset token is required' });
    }
    if (!password || String(password).length < 8) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 8 characters' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.findOneAndUpdate(
      {
        resetPasswordTokenHash: hashResetToken(rawToken),
        resetPasswordExpiresAt: { $gt: new Date() },
      },
      {
        $set: {
          passwordHash,
          resetPasswordTokenHash: null,
          resetPasswordExpiresAt: null,
        },
      },
      { new: true }
    );

    if (!user) {
      return res
        .status(400)
        .json({ error: 'Invalid or expired password reset link' });
    }

    await logActivity(req, {
      userId: user._id,
      action: 'auth.password_reset_completed',
      summary: 'Reset account password',
    });

    res.json({
      ok: true,
      message: 'Password updated. You can now sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
