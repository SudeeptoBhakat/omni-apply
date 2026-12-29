const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const ai = require('../services/ai');

ai.parseResumeDocument = async (text) => {
  assert.ok(text.includes('JANE DOE'));
  return {
    basics: {
      name: 'Imported User',
      email: 'imported@example.com',
      links: ['https://github.com/imported'],
      unknownField: 'ignored',
    },
    education: [
      {
        school: 'Test Institute',
        degree: 'MCA',
        startDate: '2024',
        endDate: '2026',
        cgpa: '8.5',
      },
    ],
    experience: [
      {
        title: 'Intern',
        employer: 'Acme',
        start: 'Jun 2025',
        end: 'Present',
        bullets: 'Built API endpoints\nFixed bugs',
      },
    ],
    projects: [
      {
        title: 'Tracker',
        technologies: 'React, Node.js',
        description: ['Shipped dashboard UI'],
      },
    ],
    skills: 'JavaScript, React, JavaScript',
    certifications: ['AWS Cloud Practitioner'],
  };
};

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

test('resume import requires auth and a supported file', async () => {
  const unauth = await fetch(`${baseUrl}/resumes/import`, { method: 'POST' });
  assert.strictEqual(unauth.status, 401);

  const noFile = await fetch(`${baseUrl}/resumes/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.strictEqual(noFile.status, 400);

  const form = new FormData();
  form.append(
    'file',
    new Blob(['not a resume'], { type: 'application/octet-stream' }),
    'resume.exe'
  );
  const badType = await fetch(`${baseUrl}/resumes/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
    body: form,
  });
  assert.strictEqual(badType.status, 400);
});

test('POST /resumes/import extracts text and returns normalized fields', async () => {
  const form = new FormData();
  form.append(
    'file',
    new Blob(
      [
        'JANE DOE\njane@example.com\nSkills: JavaScript, React\nExperience: Intern at Acme\nEducation: MCA, Test Institute',
      ],
      { type: 'text/plain' }
    ),
    'jane-resume.txt'
  );

  const res = await fetch(`${baseUrl}/resumes/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
    body: form,
  });
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.fileName, 'jane-resume.txt');
  assert.ok(body.characters > 20);
  assert.strictEqual(body.resume.basics.name, 'Imported User');
  assert.strictEqual(body.resume.basics.email, 'imported@example.com');
  assert.strictEqual(body.resume.basics.unknownField, undefined);
  assert.deepStrictEqual(body.resume.basics.links, [
    'https://github.com/imported',
  ]);
  assert.deepStrictEqual(body.resume.education, [
    {
      institute: 'Test Institute',
      degree: 'MCA',
      from: '2024',
      to: '2026',
      score: '8.5',
    },
  ]);
  assert.deepStrictEqual(body.resume.experience, [
    {
      role: 'Intern',
      company: 'Acme',
      from: 'Jun 2025',
      to: 'Present',
      points: ['Built API endpoints', 'Fixed bugs'],
    },
  ]);
  assert.deepStrictEqual(body.resume.projects, [
    {
      name: 'Tracker',
      stack: ['React', 'Node.js'],
      points: ['Shipped dashboard UI'],
    },
  ]);
  assert.deepStrictEqual(body.resume.skills, ['JavaScript', 'React']);
  assert.deepStrictEqual(body.resume.certifications, [
    'AWS Cloud Practitioner',
  ]);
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
