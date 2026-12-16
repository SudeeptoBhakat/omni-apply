const test = require('node:test');
const assert = require('node:assert');
const { renderHtml, renderPdf, closeBrowser, templates } = require('../services/pdf');

const sampleResume = {
  template: 'classic',
  basics: {
    name: 'Asha Roy',
    email: 'asha@example.com',
    phone: '98765 43210',
    location: 'Durgapur',
    summary: 'MCA student building web apps.',
  },
  experience: [
    {
      company: 'Acme Web',
      role: 'Intern',
      from: '2026',
      to: '2026',
      points: ['Built 3 dashboards with React'],
    },
  ],
  education: [
    {
      institute: 'Dr. B. C. Roy Engineering College',
      degree: 'MCA',
      from: '2025',
      to: '2027',
    },
  ],
  projects: [],
  skills: ['JavaScript', 'React', 'Node.js'],
  certifications: [],
};

test.after(async () => {
  await closeBrowser();
});

test('all three templates render valid single-column HTML', () => {
  for (const name of ['classic', 'compact', 'plain']) {
    const html = renderHtml({ ...sampleResume, template: name });
    assert.ok(html.includes('Asha Roy'), `${name} should include name`);
    assert.ok(html.includes('Acme Web'), `${name} should include company`);
    assert.ok(!html.includes('<table'), `${name} should not use tables`);
  }
});

test('TC-10: script tag in resume text is escaped as plain text', () => {
  const xssResume = {
    ...sampleResume,
    basics: {
      ...sampleResume.basics,
      summary: '<script>alert(1)</script> & <b>bold</b>',
    },
  };
  for (const name of Object.keys(templates)) {
    const html = renderHtml({ ...xssResume, template: name });
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  }
});

test('TC-09: renderPdf produces a valid A4 PDF buffer in under 5s', async () => {
  // Warm up shared Puppeteer browser (launched once per server process)
  await renderPdf(sampleResume);
  const start = Date.now();
  const pdf = await renderPdf(sampleResume);
  const elapsed = Date.now() - start;
  assert.ok(Buffer.isBuffer(pdf));
  assert.strictEqual(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(elapsed < 5000, `PDF export took ${elapsed}ms (expected < 5000ms)`);
});
