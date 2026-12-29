const test = require('node:test');
const assert = require('node:assert');
const {
  normalizeParsedResume,
  extractText,
  hasResumeContent,
  cleanText,
} = require('../services/resumeImport');

function makeTextPdf(text) {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((obj, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'binary');
}

test('normalizeParsedResume maps AI output into the resume schema', () => {
  const parsed = normalizeParsedResume({
    resume: {
      basics: {
        fullName: 'Asha Roy',
        phoneNumber: '98765 43210',
        websites: ['https://github.com/asha'],
      },
      education: [{ university: 'ABC College', program: 'MCA', graduationYear: '2026' }],
      experience: [
        {
          position: 'Intern',
          organization: 'Acme',
          highlights: 'Built APIs\n\nFixed bugs',
        },
      ],
      projects: [{ title: 'Shop App', tech: 'React, Node.js', bullets: ['Built billing'] }],
      technicalSkills: ['React', 'react', 'Node.js'],
      certificates: ['AWS Cloud Practitioner'],
    },
  });

  assert.strictEqual(parsed.basics.name, 'Asha Roy');
  assert.strictEqual(parsed.basics.phone, '98765 43210');
  assert.deepStrictEqual(parsed.basics.links, ['https://github.com/asha']);
  assert.deepStrictEqual(parsed.education, [
    {
      institute: 'ABC College',
      degree: 'MCA',
      from: '',
      to: '2026',
      score: '',
    },
  ]);
  assert.deepStrictEqual(parsed.experience[0].points, [
    'Built APIs',
    'Fixed bugs',
  ]);
  assert.deepStrictEqual(parsed.projects[0].stack, ['React', 'Node.js']);
  assert.deepStrictEqual(parsed.skills, ['React', 'Node.js']);
  assert.deepStrictEqual(parsed.certifications, ['AWS Cloud Practitioner']);
});

test('normalizeParsedResume tolerates missing or malformed values', () => {
  const parsed = normalizeParsedResume(null);
  assert.strictEqual(parsed.basics.name, '');
  assert.deepStrictEqual(parsed.education, []);
  assert.deepStrictEqual(parsed.experience, []);
  assert.deepStrictEqual(parsed.projects, []);
  assert.deepStrictEqual(parsed.skills, []);
  assert.deepStrictEqual(parsed.certifications, []);
  assert.strictEqual(hasResumeContent(parsed), false);
});

test('extractText reads TXT and PDF resumes', async () => {
  const txt = await extractText({
    originalname: 'resume.txt',
    buffer: Buffer.from('Jane Doe\njane@example.com\nSkills: React, Node.js'),
  });
  assert.ok(txt.includes('Jane Doe'));

  const pdf = await extractText({
    originalname: 'resume.pdf',
    buffer: makeTextPdf(
      'Jane Doe jane@example.com Skills React Node.js Experience Developer at Acme 2024'
    ),
  });
  assert.ok(pdf.includes('Jane Doe'));
  assert.ok(pdf.includes('React'));
});

test('extractText rejects unsupported, empty and unreadable files', async () => {
  await assert.rejects(
    () =>
      extractText({
        originalname: 'resume.exe',
        buffer: Buffer.from('hello'),
      }),
    (err) => err.status === 400
  );

  await assert.rejects(
    () =>
      extractText({
        originalname: 'resume.txt',
        buffer: Buffer.from('too short'),
      }),
    (err) => err.status === 422
  );

  await assert.rejects(
    () =>
      extractText({
        originalname: 'resume.pdf',
        buffer: Buffer.from('not really a pdf'),
      }),
    (err) => err.status === 422
  );
});

test('cleanText normalizes whitespace and caps length', () => {
  const cleaned = cleanText('  Hello   world  \r\n\r\n\r\nNext\tline\u0000  ');
  assert.strictEqual(cleaned, 'Hello world\n\nNext line');
  assert.ok(cleanText('a'.repeat(30000)).length <= 18000);
});
