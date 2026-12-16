require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const test = require('node:test');
const assert = require('node:assert');
const { findInvented } = require('../services/guard');
const { coverage, resumeToText } = require('../services/coverage');
const { extractKeywords, tailorResume } = require('../services/ai');

const base = {
  basics: {
    name: 'Asha Roy',
    email: 'asha@example.com',
    phone: '98765 43210',
    location: 'Durgapur',
    links: ['github.com/asharoy'],
    summary: 'MCA student building web apps with React and Node.js.',
  },
  skills: ['JavaScript', 'React', 'Node.js', 'MongoDB'],
  certifications: ['AWS Cloud Practitioner'],
  education: [
    {
      institute: 'Dr. B. C. Roy Engineering College',
      degree: 'MCA',
      from: '2025',
      to: '2027',
    },
  ],
  experience: [
    {
      company: 'Acme Web',
      role: 'Intern',
      from: '2026',
      to: '2026',
      points: ['Built 3 dashboards with React'],
    },
  ],
  projects: [
    {
      name: 'Inventory tracker',
      stack: ['React', 'Node.js'],
      points: ['Stock and billing screens'],
    },
  ],
};

test('accepts a reordered skill list with identical facts', () => {
  const draft = { ...base, skills: ['React', 'Node.js', 'JavaScript', 'MongoDB'] };
  assert.deepStrictEqual(findInvented(base, draft), []);
});

test('rejects an invented skill', () => {
  const draft = { ...base, skills: [...base.skills, 'Kubernetes'] };
  assert.deepStrictEqual(findInvented(base, draft), ['skill: Kubernetes']);
});

test('rejects a new employer', () => {
  const draft = {
    ...base,
    experience: [{ company: 'Globex', role: 'Intern', points: [] }],
  };
  assert.ok(findInvented(base, draft).includes('employer: Globex'));
});

test('rejects a new degree and institute', () => {
  const draft = {
    ...base,
    education: [{ institute: 'MIT', degree: 'PhD' }],
  };
  const problems = findInvented(base, draft);
  assert.ok(problems.includes('degree: PhD'));
  assert.ok(problems.includes('institute: MIT'));
});

test('rejects a new certification', () => {
  const draft = {
    ...base,
    certifications: [...base.certifications, 'CISSP'],
  };
  assert.ok(findInvented(base, draft).includes('certification: CISSP'));
});

test('rejects a new project and new project technology', () => {
  const draft = {
    ...base,
    projects: [
      ...base.projects,
      { name: 'AI Bot', stack: ['Rust'], points: [] },
    ],
  };
  const problems = findInvented(base, draft);
  assert.ok(problems.includes('project: AI Bot'));
  assert.ok(problems.includes('project tech: Rust'));
});

test('rejects a changed or invented number', () => {
  const draft = {
    ...base,
    experience: [
      {
        company: 'Acme Web',
        role: 'Intern',
        points: ['Built 5 dashboards with React'],
      },
    ],
  };
  assert.ok(findInvented(base, draft).includes('number: 5'));
});

test('rejects changed name or contact details', () => {
  const draft = {
    ...base,
    basics: { ...base.basics, email: 'other@example.com' },
  };
  assert.ok(findInvented(base, draft).includes('contact: email'));
});

test('coverage counts matched and missing keywords including multi-word', () => {
  const r = coverage(['react', 'node.js', 'docker', 'rest api'], 'Built REST API apps with React and Node.js');
  assert.strictEqual(r.score, 3 / 4);
  assert.deepStrictEqual(r.matched, ['react', 'node.js', 'rest api']);
  assert.deepStrictEqual(r.missing, ['docker']);
});

test('coverage of an empty keyword list is zero', () => {
  assert.strictEqual(coverage([], resumeToText(base)).score, 0);
});

test('TC-16: Mistral AI extracts keywords and tailors without inventing facts', async (t) => {
  if (!process.env.AI_API_KEY) return t.skip('AI_API_KEY not set');
  const jobText =
    'Brightlane Labs seeks a React Developer Intern. Skills needed: React, JavaScript, Node.js, MongoDB, Docker, Git.';
  const kw = await extractKeywords(jobText);
  assert.ok(kw.length > 0, 'Should extract keywords');
  assert.ok(kw.some((k) => k.includes('react')), 'Should include react');

  const draft = await tailorResume(base, jobText, kw);
  assert.ok(draft && draft.basics, 'Tailored draft should have resume shape');
  const problems = findInvented(base, draft);
  assert.deepStrictEqual(problems, [], `Guard found unexpected issues: ${problems.join(', ')}`);
});
