const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const app = require('../server');
const { createTestServer } = require('../../test-site/server');
const { assertSafeUrl } = require('../services/ssrf');
const { allowed } = require('../services/scraper');

let apiServer;
let testSiteServer;
let apiBase;
let siteBase;
let token;
let targetId;
const suffix = Date.now();

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await new Promise((resolve) => {
    apiServer = app.listen(0, () => {
      apiBase = `http://127.0.0.1:${apiServer.address().port}/api`;
      resolve();
    });
  });
  await new Promise((resolve) => {
    testSiteServer = createTestServer().listen(0, () => {
      siteBase = `http://127.0.0.1:${testSiteServer.address().port}`;
      resolve();
    });
  });

  const reg = await fetch(`${apiBase}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Scanner Tester',
      email: `scan_${suffix}@example.com`,
      password: 'password123',
    }),
  });
  token = (await reg.json()).token;
});

test.after(async () => {
  if (token) {
    await fetch(`${apiBase}/me`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  await new Promise((resolve) => apiServer?.close(resolve));
  await new Promise((resolve) => testSiteServer?.close(resolve));
  await mongoose.disconnect();
});

test('SSRF protection blocks private/loopback when ALLOW_LOCAL_TEST_SITE=false', async () => {
  const prev = process.env.ALLOW_LOCAL_TEST_SITE;
  process.env.ALLOW_LOCAL_TEST_SITE = 'false';
  try {
    await assert.rejects(() => assertSafeUrl('http://127.0.0.1:4000/careers'));
    await assert.rejects(() => assertSafeUrl('http://localhost:4000/careers'));
    await assert.rejects(() => assertSafeUrl('http://10.0.0.1/careers'));
    await assert.rejects(() => assertSafeUrl('http://192.168.1.1/careers'));
    await assert.rejects(() => assertSafeUrl('http://169.254.169.254/latest'));
    await assert.rejects(() => assertSafeUrl('ftp://example.com/file'));
  } finally {
    process.env.ALLOW_LOCAL_TEST_SITE = prev;
  }
});

test('TC-12 & TC-13: target URL validation and creation', async () => {
  const bad = await fetch(`${apiBase}/targets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ company: 'Bad Co', careersUrl: 'not-a-url' }),
  });
  assert.strictEqual(bad.status, 400);

  const ok = await fetch(`${apiBase}/targets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      company: 'Local Test Co',
      careersUrl: `${siteBase}/careers`,
      recruiterEmail: 'hr@localtest.example',
    }),
  });
  assert.strictEqual(ok.status, 201);
  const created = await ok.json();
  assert.strictEqual(created.recruiterEmail, 'hr@localtest.example');
  targetId = created._id;
});

test('TC-14: scan finds 3 jobs on first scan and 0 duplicates on second scan', async () => {
  const first = await fetch(`${apiBase}/targets/${targetId}/scan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(first.status, 200);
  const firstData = await first.json();
  assert.strictEqual(firstData.found, 3);
  assert.ok(firstData.jobs.every((j) => j.recruiterEmail));

  const second = await fetch(`${apiBase}/targets/${targetId}/scan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(second.status, 200);
  const secondData = await second.json();
  assert.strictEqual(secondData.found, 0);

  const jobsRes = await fetch(`${apiBase}/jobs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(jobsRes.status, 200);
  const jobsList = await jobsRes.json();
  assert.strictEqual(jobsList.length, 3);
});

test('TC-15: robots.txt disallows /private-careers', async () => {
  assert.strictEqual(await allowed(`${siteBase}/careers`), true);
  assert.strictEqual(await allowed(`${siteBase}/private-careers`), false);

  const blockedTarget = await fetch(`${apiBase}/targets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      company: 'Blocked Co',
      careersUrl: `${siteBase}/private-careers`,
    }),
  });
  const t = await blockedTarget.json();

  const scanRes = await fetch(`${apiBase}/targets/${t._id}/scan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(scanRes.status, 403);
  const body = await scanRes.json();
  assert.match(body.error, /robots\.txt/i);
});
