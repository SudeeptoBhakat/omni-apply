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
const emailA = `testa_${suffix}@example.com`;
const emailB = `testb_${suffix}@example.com`;
let tokenA;
let tokenB;

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}/api`;
      resolve();
    });
  });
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
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
});

test('TC-01: register with valid details returns 201 and token', async () => {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Asha Roy', email: emailA, password: 'password123' }),
  });
  assert.strictEqual(res.status, 201);
  const data = await res.json();
  assert.ok(data.token);
  assert.strictEqual(data.user.email, emailA);
  assert.strictEqual(data.user.autoApplyMode, 'manual');
  tokenA = data.token;
});

test('TC-02: register with existing email returns 409', async () => {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Asha Two', email: emailA, password: 'password123' }),
  });
  assert.strictEqual(res.status, 409);
});

test('TC-03: register with 5-char password returns 400', async () => {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Short Pass', email: `short_${suffix}@example.com`, password: '12345' }),
  });
  assert.strictEqual(res.status, 400);
});

test('TC-04: login with wrong password returns 401', async () => {
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: emailA, password: 'wrongpassword' }),
  });
  assert.strictEqual(res.status, 401);
  const data = await res.json();
  assert.strictEqual(data.token, undefined);
});

test('TC-05: protected route without token returns 401', async () => {
  const res = await fetch(`${baseUrl}/me`);
  assert.strictEqual(res.status, 401);
});

test('owner isolation and /api/me update', async () => {
  const regB = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'User B', email: emailB, password: 'password123' }),
  });
  assert.strictEqual(regB.status, 201);
  tokenB = (await regB.json()).token;

  const meA = await fetch(`${baseUrl}/me`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  const meB = await fetch(`${baseUrl}/me`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.strictEqual((await meA.json()).email, emailA);
  assert.strictEqual((await meB.json()).email, emailB);

  const putA = await fetch(`${baseUrl}/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({ autoApplyMode: 'autonomous' }),
  });
  assert.strictEqual(putA.status, 200);
  assert.strictEqual((await putA.json()).autoApplyMode, 'autonomous');
});
