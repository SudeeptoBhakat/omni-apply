const mongoose = require('mongoose');
const User = require('../models/User');

module.exports = async function adminOnly(req, res, next) {
  try {
    if (!req.userId) {
      return res.status(401).json({ error: 'Login required' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.userId)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const user = await User.findById(req.userId).select('role').lean();
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  } catch (err) {
    next(err);
  }
};
