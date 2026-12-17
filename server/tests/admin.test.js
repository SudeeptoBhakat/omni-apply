const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const app = require('../server');
const User = require('../models/User');

let server;
let baseUrl;
const suffix = Date.now();
const userEmail = `adminuser_${suffix}@example.com`;
const adminEmail = `admin_${suffix}@example.com`;
let userToken;
let adminToken;
let userId;
let adminId;
let resumeId;
let targetId;

const auth = (token) => ({
  Authorization: `Bearer ${token}`,
});
const jsonHeaders = (token) => ({
  'Content-Type': 'application/json',
  ...auth(token),
});

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  const regUser = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Admin Target User',
      email: userEmail,
      password: 'password123',
    }),
  });
  const userData = await regUser.json();
  userToken = userData.token;
  userId = userData.user.id;
  assert.strictEqual(userData.user.role, 'user');

  const regAdmin = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Site Admin',
      email: adminEmail,
      password: 'password123',
    }),
  });
  const adminData = await regAdmin.json();
  adminId = adminData.user.id;

  await User.updateOne({ _id: adminId }, { $set: { role: 'admin' } });
  const login = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: 'password123' }),
  });
  const loginData = await login.json();
  adminToken = loginData.token;
  assert.strictEqual(loginData.user.role, 'admin');

  const resumeRes = await fetch(`${baseUrl}/resumes`, {
    method: 'POST',
    headers: jsonHeaders(userToken),
    body: JSON.stringify({
      title: 'Admin Test Resume',
      basics: { name: 'Admin Target User', email: userEmail },
      skills: ['React', 'Node.js'],
    }),
  });
  resumeId = (await resumeRes.json())._id;
  await fetch(`${baseUrl}/resumes/${resumeId}`, {
    method: 'PUT',
    headers: jsonHeaders(userToken),
    body: JSON.stringify({ title: 'Admin Test Resume Updated' }),
  });

  await fetch(`${baseUrl}/me`, {
    method: 'PUT',
    headers: jsonHeaders(userToken),
    body: JSON.stringify({ autoApplyMode: 'autonomous' }),
  });

  const targetRes = await fetch(`${baseUrl}/targets`, {
    method: 'POST',
    headers: jsonHeaders(userToken),
    body: JSON.stringify({
      company: 'Admin Test Co',
      careersUrl: 'https://example.com/careers',
    }),
  });
  targetId = (await targetRes.json())._id;
});

test.after(async () => {
  for (const token of [userToken, adminToken]) {
    if (token) {
      await fetch(`${baseUrl}/me`, {
        method: 'DELETE',
        headers: auth(token),
      }).catch(() => {});
    }
  }
  await User.deleteMany({ _id: { $in: [userId, adminId].filter(Boolean) } }).catch(
    () => {}
  );
  await new Promise((resolve) => server?.close(resolve));
  await mongoose.disconnect();
});

test('admin routes reject unauthenticated and non-admin requests', async () => {
  const anon = await fetch(`${baseUrl}/admin/overview`);
  assert.strictEqual(anon.status, 401);

  const normal = await fetch(`${baseUrl}/admin/overview`, {
    headers: auth(userToken),
  });
  assert.strictEqual(normal.status, 403);

  const normalUsers = await fetch(`${baseUrl}/admin/users`, {
    headers: auth(userToken),
  });
  assert.strictEqual(normalUsers.status, 403);

  const me = await fetch(`${baseUrl}/me`, { headers: auth(adminToken) });
  assert.strictEqual((await me.json()).role, 'admin');
});

test('admin overview returns platform stats and recent activity', async () => {
  const res = await fetch(`${baseUrl}/admin/overview`, {
    headers: auth(adminToken),
  });
  assert.strictEqual(res.status, 200);
  const data = await res.json();
  assert.ok(data.stats.users >= 2);
  assert.ok(data.stats.activities >= 5);
  assert.ok(Array.isArray(data.recentActivity));
  assert.ok(data.recentActivity.some((a) => a.action === 'auth.register'));
  assert.ok(Array.isArray(data.statusBreakdown));
  assert.ok(Array.isArray(data.recentUsers));
});

test('admin users list shows counts and supports search', async () => {
  const res = await fetch(
    `${baseUrl}/admin/users?q=${encodeURIComponent(userEmail)}`,
    { headers: auth(adminToken) }
  );
  assert.strictEqual(res.status, 200);
  const data = await res.json();
  assert.strictEqual(data.total, 1);
  const row = data.items[0];
  assert.strictEqual(row.email, userEmail);
  assert.strictEqual(row.autoApplyMode, 'autonomous');
  assert.strictEqual(row.stats.resumes, 1);
  assert.strictEqual(row.stats.targets, 1);
  assert.ok(row.stats.activities >= 5);
  assert.ok(row.stats.lastActiveAt);
  assert.strictEqual(row.passwordHash, undefined);
});

test('admin can inspect one user with resumes, targets, and activity', async () => {
  const res = await fetch(`${baseUrl}/admin/users/${userId}`, {
    headers: auth(adminToken),
  });
  assert.strictEqual(res.status, 200);
  const data = await res.json();
  assert.strictEqual(data.user.email, userEmail);
  assert.strictEqual(data.user.passwordHash, undefined);
  assert.strictEqual(data.resumes.length, 1);
  assert.strictEqual(data.resumes[0].title, 'Admin Test Resume Updated');
  assert.strictEqual(data.targets.length, 1);
  assert.strictEqual(String(data.targets[0]._id), String(targetId));
  assert.strictEqual(data.stats.resumes, 1);
  assert.strictEqual(data.stats.targets, 1);
  assert.ok(data.stats.activities >= 5);
  assert.ok(data.activities.some((a) => a.action === 'profile.update'));
  assert.ok(data.activities.some((a) => a.action === 'target.create'));
  assert.ok(data.activities.some((a) => a.action === 'resume.create'));
  assert.ok(data.activities.some((a) => a.action === 'resume.update'));

  const missing = await fetch(`${baseUrl}/admin/users/not-an-id`, {
    headers: auth(adminToken),
  });
  assert.strictEqual(missing.status, 404);
});

test('admin activity feed supports type, user, search, and pagination filters', async () => {
  const byType = await fetch(
    `${baseUrl}/admin/activities?type=resume&userId=${userId}&limit=2`,
    { headers: auth(adminToken) }
  );
  assert.strictEqual(byType.status, 200);
  const typeData = await byType.json();
  assert.strictEqual(typeData.total, 2);
  assert.strictEqual(typeData.items.length, 2);
  assert.ok(typeData.items.every((a) => a.type === 'resume'));
  assert.ok(typeData.items.every((a) => a.user.email === userEmail));
  assert.strictEqual(typeData.pages, 1);

  const bySearch = await fetch(
    `${baseUrl}/admin/activities?q=${encodeURIComponent('Admin Test Co')}`,
    { headers: auth(adminToken) }
  );
  const searchData = await bySearch.json();
  assert.ok(searchData.items.some((a) => a.action === 'target.create'));
  assert.ok(
    searchData.items.every((a) => a.summary.includes('Admin Test Co'))
  );
});
