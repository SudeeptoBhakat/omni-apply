const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const app = require('../server');

let server;
let baseUrl;
const suffix = Date.now();
let tokenA;
let tokenB;
let resumeAId;

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  const regA = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'User A',
      email: `resa_${suffix}@example.com`,
      password: 'password123',
    }),
  });
  tokenA = (await regA.json()).token;

  const regB = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'User B',
      email: `resb_${suffix}@example.com`,
      password: 'password123',
    }),
  });
  tokenB = (await regB.json()).token;
});

test.after(async () => {
  for (const token of [tokenA, tokenB]) {
    if (token) {
      await fetch(`${baseUrl}/me`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }
  await new Promise((resolve) => server?.close(resolve));
  await mongoose.disconnect();
});

test('first resume becomes base resume and second does not', async () => {
  const res1 = await fetch(`${baseUrl}/resumes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      title: 'Base resume',
      basics: { name: 'Asha Roy', email: 'asha@example.com' },
      skills: ['JavaScript', 'React'],
    }),
  });
  assert.strictEqual(res1.status, 201);
  const doc1 = await res1.json();
  assert.strictEqual(doc1.isBase, true);
  resumeAId = doc1._id;

  const res2 = await fetch(`${baseUrl}/resumes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({ title: 'Secondary', isBase: true }),
  });
  assert.strictEqual(res2.status, 201);
  const doc2 = await res2.json();
  assert.strictEqual(doc2.isBase, false);
});

test('PUT updates resume data and ignores user/isBase tamper', async () => {
  const res = await fetch(`${baseUrl}/resumes/${resumeAId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      isBase: false,
      basics: { name: 'Asha Roy', location: 'Durgapur' },
      skills: ['JavaScript', 'React', 'Node.js'],
      certifications: ['AWS Cloud Practitioner'],
    }),
  });
  assert.strictEqual(res.status, 200);
  const updated = await res.json();
  assert.strictEqual(updated.isBase, true);
  assert.strictEqual(updated.basics.location, 'Durgapur');
  assert.deepStrictEqual(updated.skills, ['JavaScript', 'React', 'Node.js']);
  assert.deepStrictEqual(updated.certifications, ['AWS Cloud Practitioner']);
});

test('TC-11: User B cannot read or update User A resume (404)', async () => {
  const getRes = await fetch(`${baseUrl}/resumes/${resumeAId}`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.strictEqual(getRes.status, 404);

  const putRes = await fetch(`${baseUrl}/resumes/${resumeAId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenB}`,
    },
    body: JSON.stringify({ title: 'Hacked' }),
  });
  assert.strictEqual(putRes.status, 404);
});
