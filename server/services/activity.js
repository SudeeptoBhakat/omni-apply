const Activity = require('../models/Activity');

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim().slice(0, 100);
  }
  return String(req.ip || req.socket?.remoteAddress || '').slice(0, 100);
}

// Records a user activity for the admin audit log. Logging failures never
// break the request that triggered them.
async function logActivity(req, { userId, action, summary, meta = {} }) {
  try {
    const id = userId || req.userId;
    if (!id) return;
    const type = String(action).split('.')[0];
    await Activity.create({
      user: id,
      type,
      action,
      summary: String(summary || action).slice(0, 500),
      meta,
      ip: clientIp(req),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
    });
  } catch (err) {
    console.error('Activity log failed:', err.message);
  }
}

module.exports = { logActivity };
