const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { logActivity } = require('../services/activity');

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

module.exports = router;
