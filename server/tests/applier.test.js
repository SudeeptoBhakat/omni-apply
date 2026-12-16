const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const app = require('../server');
const { createTestServer, submissions } = require('../../test-site/server');
const { applyToJob } = require('../services/applier');
const { closeBrowser } = require('../services/pdf');
const { Application, Target, Job } = require('../models/Application');

let apiServer;
let testSiteServer;
let apiBase;
let siteBase;
let token;
let userId;
let targetId;
let resumeId;
const suffix = Date.now();
const AGENT_KEY = process.env.AGENT_KEY;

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
      name: 'Applier Tester',
      email: `apply_${suffix}@example.com`,
      password: 'password123',
    }),
  });
  const regData = await reg.json();
  token = regData.token;
  userId = regData.user.id;

  const resCreate = await fetch(`${apiBase}/resumes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      title: 'Base resume',
      basics: {
        name: 'Asha Roy',
        email: 'asha@example.com',
        phone: '9876543210',
        location: 'Durgapur',
        summary: 'MCA student building web applications with React and Node.js.',
      },
      skills: ['JavaScript', 'React', 'Node.js', 'MongoDB', 'Git'],
      experience: [
        {
          company: 'Acme Web',
          role: 'Intern',
          from: '2026',
          to: '2026',
          points: ['Built 3 dashboards with React'],
        },
      ],
    }),
  });
  resumeId = (await resCreate.json())._id;

  const tCreate = await fetch(`${apiBase}/targets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      company: 'Local Test Co',
      careersUrl: `${siteBase}/careers`,
    }),
  });
  targetId = (await tCreate.json())._id;
});

test.after(async () => {
  if (token) {
    await fetch(`${apiBase}/me`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  await closeBrowser();
  await new Promise((resolve) => apiServer?.close(resolve));
  await new Promise((resolve) => testSiteServer?.close(resolve));
  await mongoose.disconnect();
});

test('TC-18: applyToJob fills form, uploads PDF, and returns APPLIED', async () => {
  const beforeCount = submissions.length;
  const result = await applyToJob(
    { url: `${siteBase}/jobs/1` },
    {
      _id: resumeId,
      template: 'classic',
      basics: {
        name: 'Asha Roy',
        email: 'asha@example.com',
        phone: '9876543210',
      },
      skills: ['JavaScript', 'React'],
    }
  );
  assert.strictEqual(result.status, 'APPLIED');
  assert.strictEqual(submissions.length, beforeCount + 1);
  assert.strictEqual(submissions[submissions.length - 1].hasPdf, true);
});

test('TC-19: applyToJob flags CAPTCHA page as NEEDS_REVIEW without submitting', async () => {
  const beforeCount = submissions.length;
  const result = await applyToJob(
    { url: `${siteBase}/jobs/captcha` },
    {
      _id: resumeId,
      template: 'classic',
      basics: { name: 'Asha Roy', email: 'asha@example.com', phone: '9876543210' },
      skills: ['Node.js'],
    }
  );
  assert.strictEqual(result.status, 'NEEDS_REVIEW');
  assert.match(result.note, /CAPTCHA/i);
  assert.strictEqual(submissions.length, beforeCount);
});

test('TC-20, TC-21, TC-22, TC-24: agent manual vs autonomous vs off modes and history', async () => {
  // Agent key guard
  const forbidden = await fetch(`${apiBase}/agent/targets`);
  assert.strictEqual(forbidden.status, 403);

  // Scan via agent
  const scanRes = await fetch(`${apiBase}/agent/scan/${targetId}`, {
    method: 'POST',
    headers: { 'x-agent-key': AGENT_KEY },
  });
  assert.strictEqual(scanRes.status, 200);
  const { applications } = await scanRes.json();
  assert.strictEqual(applications.length, 3);

  // TC-20: Manual mode stops at PENDING_APPROVAL
  const proc1 = await fetch(`${apiBase}/agent/process/${applications[0]}`, {
    method: 'POST',
    headers: { 'x-agent-key': AGENT_KEY },
  });
  assert.strictEqual(proc1.status, 200);
  const proc1Data = await proc1.json();
  assert.ok(['PENDING_APPROVAL', 'NEEDS_REVIEW'].includes(proc1Data.status));

  // Unapproved apply in manual mode skips
  const skipApply = await fetch(`${apiBase}/agent/apply/${applications[0]}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-agent-key': AGENT_KEY,
    },
    body: JSON.stringify({ approved: false }),
  });
  assert.strictEqual((await skipApply.json()).skipped, true);

  // Switch to autonomous mode (TC-21)
  await fetch(`${apiBase}/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ autoApplyMode: 'autonomous' }),
  });

  const proc2 = await fetch(`${apiBase}/agent/process/${applications[1]}`, {
    method: 'POST',
    headers: { 'x-agent-key': AGENT_KEY },
  });
  const proc2Data = await proc2.json();
  assert.ok(['TAILORED', 'NEEDS_REVIEW'].includes(proc2Data.status));

  if (proc2Data.status === 'TAILORED') {
    const queue = await (
      await fetch(`${apiBase}/agent/queue`, { headers: { 'x-agent-key': AGENT_KEY } })
    ).json();
    assert.ok(queue.some((q) => q._id === applications[1]));

    const autoApply = await fetch(`${apiBase}/agent/apply/${applications[1]}`, {
      method: 'POST',
      headers: { 'x-agent-key': AGENT_KEY },
    });
    assert.strictEqual((await autoApply.json()).status, 'APPLIED');

    // Duplicate apply must skip
    const dupApply = await fetch(`${apiBase}/agent/apply/${applications[1]}`, {
      method: 'POST',
      headers: { 'x-agent-key': AGENT_KEY },
    });
    assert.strictEqual((await dupApply.json()).skipped, true);
  }

  // TC-24: History has entries newest first
  const detail = await (
    await fetch(`${apiBase}/applications/${applications[1]}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  ).json();
  assert.ok(detail.history.length >= 2);
  assert.ok(new Date(detail.history[0].at) >= new Date(detail.history[1].at));

  // TC-22: Agent mode off excludes targets
  await fetch(`${apiBase}/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ autoApplyMode: 'off' }),
  });
  const agentTargets = await (
    await fetch(`${apiBase}/agent/targets`, { headers: { 'x-agent-key': AGENT_KEY } })
  ).json();
  assert.strictEqual(
    agentTargets.some((t) => String(t._id) === String(targetId)),
    false
  );
});
