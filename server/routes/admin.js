const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const adminOnly = require('../middleware/admin');
const User = require('../models/User');
const Resume = require('../models/Resume');
const { Target, Job, Application } = require('../models/Application');
const Activity = require('../models/Activity');

router.use(auth, adminOnly);

const ACTIVITY_TYPES = [
  'auth',
  'profile',
  'resume',
  'target',
  'job',
  'application',
  'agent',
];
const MODES = ['off', 'manual', 'autonomous'];

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const objectId = (value) =>
  mongoose.Types.ObjectId.isValid(value)
    ? new mongoose.Types.ObjectId(value)
    : null;

const pageParams = (query, defaultLimit) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, parseInt(query.limit, 10) || defaultLimit)
  );
  return { page, limit, skip: (page - 1) * limit };
};

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role === 'admin' ? 'admin' : 'user',
  autoApplyMode: user.autoApplyMode,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const emptyStats = () => ({
  resumes: 0,
  baseResumes: 0,
  tailoredResumes: 0,
  targets: 0,
  applications: 0,
  applied: 0,
  pending: 0,
  failed: 0,
  needsReview: 0,
  tailored: 0,
  discovered: 0,
  activities: 0,
  lastActiveAt: null,
});

async function statsForUsers(ids) {
  const map = new Map();
  if (!ids.length) return map;

  const match = { user: { $in: ids } };
  const [resumeRows, targetRows, appRows, activityRows] = await Promise.all([
    Resume.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$user',
          resumes: { $sum: 1 },
          baseResumes: {
            $sum: { $cond: [{ $eq: ['$isBase', true] }, 1, 0] },
          },
        },
      },
    ]),
    Target.aggregate([
      { $match: match },
      { $group: { _id: '$user', targets: { $sum: 1 } } },
    ]),
    Application.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$user',
          applications: { $sum: 1 },
          applied: {
            $sum: { $cond: [{ $eq: ['$status', 'APPLIED'] }, 1, 0] },
          },
          pending: {
            $sum: {
              $cond: [{ $eq: ['$status', 'PENDING_APPROVAL'] }, 1, 0],
            },
          },
          failed: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          needsReview: {
            $sum: { $cond: [{ $eq: ['$status', 'NEEDS_REVIEW'] }, 1, 0] },
          },
          tailored: {
            $sum: { $cond: [{ $eq: ['$status', 'TAILORED'] }, 1, 0] },
          },
          discovered: {
            $sum: { $cond: [{ $eq: ['$status', 'DISCOVERED'] }, 1, 0] },
          },
        },
      },
    ]),
    Activity.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$user',
          activities: { $sum: 1 },
          lastActiveAt: { $max: '$createdAt' },
        },
      },
    ]),
  ]);

  for (const id of ids) map.set(String(id), emptyStats());

  for (const row of resumeRows) {
    const stats = map.get(String(row._id));
    if (!stats) continue;
    stats.resumes = row.resumes;
    stats.baseResumes = row.baseResumes;
    stats.tailoredResumes = row.resumes - row.baseResumes;
  }
  for (const row of targetRows) {
    const stats = map.get(String(row._id));
    if (stats) stats.targets = row.targets;
  }
  for (const row of appRows) {
    const stats = map.get(String(row._id));
    if (!stats) continue;
    stats.applications = row.applications;
    stats.applied = row.applied;
    stats.pending = row.pending;
    stats.failed = row.failed;
    stats.needsReview = row.needsReview;
    stats.tailored = row.tailored;
    stats.discovered = row.discovered;
  }
  for (const row of activityRows) {
    const stats = map.get(String(row._id));
    if (!stats) continue;
    stats.activities = row.activities;
    stats.lastActiveAt = row.lastActiveAt;
  }
  return map;
}

const serializeActivity = (activity) => {
  const rawUser = activity.user;
  const user =
    rawUser && rawUser._id
      ? {
          _id: rawUser._id,
          name: rawUser.name || 'Deleted user',
          email: rawUser.email || '',
        }
      : rawUser
        ? { _id: rawUser, name: 'Deleted user', email: '' }
        : null;
  return {
    _id: activity._id,
    type: activity.type,
    action: activity.action,
    summary: activity.summary,
    meta: activity.meta || {},
    ip: activity.ip || '',
    userAgent: activity.userAgent || '',
    createdAt: activity.createdAt,
    user,
  };
};

router.get('/overview', async (req, res, next) => {
  try {
    const [
      users,
      admins,
      activeUsers,
      resumes,
      targets,
      jobs,
      applications,
      pendingApprovals,
      applied,
      failed,
      activities,
      statusRows,
      recentActivityRows,
      recentUserRows,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ autoApplyMode: { $ne: 'off' } }),
      Resume.countDocuments(),
      Target.countDocuments(),
      Job.countDocuments(),
      Application.countDocuments(),
      Application.countDocuments({ status: 'PENDING_APPROVAL' }),
      Application.countDocuments({ status: 'APPLIED' }),
      Application.countDocuments({ status: 'FAILED' }),
      Activity.countDocuments(),
      Application.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Activity.find()
        .sort('-createdAt')
        .limit(10)
        .populate('user', 'name email')
        .lean(),
      User.find()
        .select('-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt')
        .sort('-createdAt')
        .limit(5)
        .lean(),
    ]);

    const recentStats = await statsForUsers(recentUserRows.map((u) => u._id));
    const recentUsers = recentUserRows.map((u) => ({
      ...publicUser(u),
      stats: recentStats.get(String(u._id)) || emptyStats(),
    }));

    res.json({
      stats: {
        users,
        admins,
        activeUsers,
        resumes,
        targets,
        jobs,
        applications,
        pendingApprovals,
        applied,
        failed,
        activities,
      },
      statusBreakdown: statusRows.map((row) => ({
        status: row._id,
        count: row.count,
      })),
      recentActivity: recentActivityRows.map(serializeActivity),
      recentUsers,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const { page, limit, skip } = pageParams(req.query, 25);
    const filter = {};

    const q = String(req.query.q || '').trim();
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: re }, { email: re }];
    }
    if (MODES.includes(req.query.mode)) filter.autoApplyMode = req.query.mode;
    if (['user', 'admin'].includes(req.query.role)) filter.role = req.query.role;

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt')
        .sort('-createdAt')
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);
    const statsMap = await statsForUsers(users.map((u) => u._id));

    res.json({
      items: users.map((u) => ({
        ...publicUser(u),
        stats: statsMap.get(String(u._id)) || emptyStats(),
      })),
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const userId = objectId(req.params.id);
    if (!userId) return res.status(404).json({ error: 'User not found' });

    const user = await User.findById(userId)
      .select('-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt')
      .lean();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [resumes, targets, appDocs, activityDocs, activityCount] =
      await Promise.all([
        Resume.find({ user: userId }).sort('-updatedAt').lean(),
        Target.find({ user: userId }).sort('-_id').lean(),
        Application.find({ user: userId })
          .populate({
            path: 'job',
            populate: {
              path: 'target',
              select: 'company logoUrl careersUrl recruiterEmail',
            },
          })
          .populate('resume', 'title template isBase')
          .sort('-updatedAt')
          .lean(),
        Activity.find({ user: userId })
          .sort('-createdAt')
          .limit(150)
          .lean(),
        Activity.countDocuments({ user: userId }),
      ]);

    const statusCounts = {};
    for (const app of appDocs) {
      statusCounts[app.status] = (statusCounts[app.status] || 0) + 1;
    }

    const userSummary = {
      _id: user._id,
      name: user.name,
      email: user.email,
    };

    const applications = appDocs.map((app) => ({
      _id: app._id,
      status: app.status,
      note: app.note || '',
      keywords: app.keywords || [],
      changes: app.changes || [],
      history: [...(app.history || [])].sort(
        (a, b) => new Date(b.at) - new Date(a.at)
      ),
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
      job: app.job
        ? {
            _id: app.job._id,
            title: app.job.title || '',
            url: app.job.url || '',
            description: app.job.description || '',
            recruiterEmail: app.job.recruiterEmail || '',
            foundAt: app.job.foundAt,
            target: app.job.target
              ? {
                  _id: app.job.target._id,
                  company: app.job.target.company || '',
                  logoUrl: app.job.target.logoUrl || '',
                  careersUrl: app.job.target.careersUrl || '',
                  recruiterEmail: app.job.target.recruiterEmail || '',
                }
              : null,
          }
        : null,
      resume: app.resume
        ? {
            _id: app.resume._id,
            title: app.resume.title || '',
            template: app.resume.template || 'classic',
            isBase: Boolean(app.resume.isBase),
          }
        : null,
    }));

    res.json({
      user: {
        ...publicUser(user),
      },
      stats: {
        resumes: resumes.length,
        baseResumes: resumes.filter((r) => r.isBase).length,
        tailoredResumes: resumes.filter((r) => !r.isBase).length,
        targets: targets.length,
        applications: applications.length,
        applied: statusCounts.APPLIED || 0,
        pending: statusCounts.PENDING_APPROVAL || 0,
        failed: statusCounts.FAILED || 0,
        needsReview: statusCounts.NEEDS_REVIEW || 0,
        tailored: statusCounts.TAILORED || 0,
        discovered: statusCounts.DISCOVERED || 0,
        activities: activityCount,
      },
      resumes,
      targets,
      applications,
      activities: activityDocs.map((activity) =>
        serializeActivity({ ...activity, user: userSummary })
      ),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/activities', async (req, res, next) => {
  try {
    const { page, limit, skip } = pageParams(req.query, 40);
    const filter = {};

    if (ACTIVITY_TYPES.includes(req.query.type)) filter.type = req.query.type;

    if (req.query.userId) {
      const userId = objectId(req.query.userId);
      if (!userId) {
        return res.json({ items: [], total: 0, page, limit, pages: 1 });
      }
      filter.user = userId;
    }

    const q = String(req.query.q || '').trim();
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      const matchingUsers = await User.find({
        $or: [{ name: re }, { email: re }],
      })
        .select('_id')
        .limit(200)
        .lean();
      const or = [{ summary: re }, { action: re }];
      if (matchingUsers.length) {
        or.push({ user: { $in: matchingUsers.map((u) => u._id) } });
      }
      filter.$or = or;
    }

    const [total, items] = await Promise.all([
      Activity.countDocuments(filter),
      Activity.find(filter)
        .sort('-createdAt')
        .skip(skip)
        .limit(limit)
        .populate('user', 'name email')
        .lean(),
    ]);

    res.json({
      items: items.map(serializeActivity),
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
