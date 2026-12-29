const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const { parseResumeDocument } = require('./ai');

const MAX_TEXT_CHARS = 18000;
const SUPPORTED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md']);
const TEXT_EXTENSIONS = new Set(['.txt', '.md']);

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function cleanText(raw) {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

async function extractText(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw httpError('Upload a resume file (PDF, DOCX, TXT or MD).', 400);
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw httpError(
      'Unsupported file type. Upload a PDF, DOCX, TXT or MD resume.',
      400
    );
  }

  let text = '';
  if (ext === '.pdf') {
    let result;
    try {
      // Copy into a fresh, zero-offset Uint8Array; the bundled PDF.js parser
      // can misread pooled Node Buffers that have a non-zero byteOffset.
      result = await pdfParse(new Uint8Array(file.buffer));
    } catch {
      throw httpError(
        'Could not read this PDF. Make sure it is a valid, unencrypted PDF resume.',
        422
      );
    }
    text = result && result.text;
  } else if (ext === '.docx') {
    let result;
    try {
      result = await mammoth.extractRawText({ buffer: file.buffer });
    } catch {
      throw httpError(
        'Could not read this DOCX file. Make sure it is a valid Word document.',
        422
      );
    }
    text = result && result.value;
  } else if (TEXT_EXTENSIONS.has(ext)) {
    if (file.buffer.includes(0)) {
      throw httpError('This text file does not look like a plain text resume.', 422);
    }
    text = file.buffer.toString('utf8');
  }

  const cleaned = cleanText(text);
  if (cleaned.replace(/\s+/g, ' ').length < 30) {
    throw httpError(
      'Could not extract readable text from this file. Scanned/image PDFs are not supported yet — upload a text-based resume.',
      422
    );
  }
  return cleaned;
}

const asString = (value, max = 500) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim().slice(0, max);
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim().slice(0, max);
  }
  if (typeof value === 'object' && typeof value.url === 'string') {
    return value.url.trim().slice(0, max);
  }
  return '';
};

const asList = (value, max = 100) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
};

const asStringList = (value, { maxItems = 100, maxLength = 400 } = {}) => {
  const seen = new Set();
  const out = [];
  for (const item of asList(value, maxItems)) {
    let str = '';
    if (typeof item === 'string' || typeof item === 'number') {
      str = asString(item, maxLength);
    } else if (item && typeof item === 'object') {
      str = asString(
        item.text || item.name || item.title || item.value || item.description || item.url,
        maxLength
      );
    }
    if (!str) continue;
    const key = str.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(str);
    if (out.length >= maxItems) break;
  }
  return out;
};

const asPoints = (value) => asStringList(value, { maxItems: 30, maxLength: 600 });

function normalizeBasics(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const name =
    asString(b.name, 160) ||
    asString(b.fullName, 160) ||
    [asString(b.firstName, 80), asString(b.lastName, 80)]
      .filter(Boolean)
      .join(' ');
  return {
    name: name.slice(0, 160),
    email: asString(b.email, 200),
    phone: asString(b.phone || b.phoneNumber || b.mobile, 60),
    location: asString(
      b.location || b.address || b.city || b.locationString,
      200
    ),
    links: asStringList(b.links || b.websites || b.profiles, {
      maxItems: 10,
      maxLength: 300,
    }),
    summary: asString(b.summary || b.about || b.objective, 2000),
  };
}

function normalizeParsedResume(raw) {
  let obj = raw;
  if (obj && typeof obj === 'object') {
    if (obj.resume && typeof obj.resume === 'object' && !obj.basics) {
      obj = obj.resume;
    } else if (obj.data && typeof obj.data === 'object' && !obj.basics) {
      obj = obj.data;
    }
  }
  if (!obj || typeof obj !== 'object') obj = {};

  const education = (Array.isArray(obj.education) ? obj.education : [])
    .map((ed) => (ed && typeof ed === 'object' ? ed : {}))
    .map((ed) => ({
      institute: asString(ed.institute || ed.school || ed.university || ed.college, 200),
      degree: asString(ed.degree || ed.program || ed.field || ed.course, 200),
      from: asString(ed.from || ed.startDate || ed.start, 60),
      to: asString(ed.to || ed.endDate || ed.end || ed.graduationYear, 60),
      score: asString(ed.score || ed.cgpa || ed.gpa || ed.grade, 80),
    }))
    .filter((ed) => ed.institute || ed.degree || ed.score)
    .slice(0, 20);

  const experience = (Array.isArray(obj.experience) ? obj.experience : [])
    .map((exp) => (exp && typeof exp === 'object' ? exp : {}))
    .map((exp) => ({
      role: asString(exp.role || exp.title || exp.position, 160),
      company: asString(exp.company || exp.employer || exp.organization, 200),
      from: asString(exp.from || exp.startDate || exp.start, 60),
      to: asString(exp.to || exp.endDate || exp.end || exp.current, 60),
      points: asPoints(exp.points || exp.bullets || exp.highlights || exp.description),
    }))
    .filter(
      (exp) =>
        exp.role || exp.company || exp.from || exp.to || exp.points.length > 0
    )
    .slice(0, 20);

  const projects = (Array.isArray(obj.projects) ? obj.projects : [])
    .map((proj) => (proj && typeof proj === 'object' ? proj : {}))
    .map((proj) => ({
      name: asString(proj.name || proj.title, 200),
      stack: asStringList(proj.stack || proj.technologies || proj.tech, {
        maxItems: 30,
        maxLength: 80,
      }),
      points: asPoints(proj.points || proj.bullets || proj.highlights || proj.description),
    }))
    .filter((proj) => proj.name || proj.stack.length > 0 || proj.points.length > 0)
    .slice(0, 20);

  return {
    basics: normalizeBasics(obj.basics || obj.contact || obj.personal),
    education,
    experience,
    projects,
    skills: asStringList(obj.skills || obj.technicalSkills, {
      maxItems: 120,
      maxLength: 100,
    }),
    certifications: asStringList(obj.certifications || obj.certificates, {
      maxItems: 60,
      maxLength: 200,
    }),
  };
}

function hasResumeContent(resume) {
  const b = resume?.basics || {};
  const count =
    (b.name ? 1 : 0) +
    (b.email ? 1 : 0) +
    (b.phone ? 1 : 0) +
    (b.summary ? 1 : 0) +
    (b.links?.length || 0) +
    (resume?.education?.length || 0) +
    (resume?.experience?.length || 0) +
    (resume?.projects?.length || 0) +
    (resume?.skills?.length || 0) +
    (resume?.certifications?.length || 0);
  return count >= 2;
}

function summarize(resume) {
  return {
    name: resume.basics?.name || '',
    education: resume.education?.length || 0,
    experience: resume.experience?.length || 0,
    projects: resume.projects?.length || 0,
    skills: resume.skills?.length || 0,
    certifications: resume.certifications?.length || 0,
  };
}

async function parseResumeFile(file) {
  const text = await extractText(file);
  let parsed;
  try {
    parsed = await parseResumeDocument(text);
  } catch (err) {
    if (err.status) throw err;
    if (err instanceof SyntaxError) {
      throw httpError('The AI returned an unreadable response. Please try again.', 502);
    }
    const wrapped = httpError(
      err.message || 'AI parsing failed. Please try again.',
      err.status >= 500 || !err.status ? 502 : err.status
    );
    throw wrapped;
  }
  const resume = normalizeParsedResume(parsed);
  if (!hasResumeContent(resume)) {
    throw httpError(
      'The AI could not find resume fields in this document. Check that the file contains your resume text.',
      422
    );
  }
  return { resume, textLength: text.length };
}

module.exports = {
  SUPPORTED_EXTENSIONS,
  cleanText,
  extractText,
  normalizeParsedResume,
  hasResumeContent,
  summarize,
  parseResumeFile,
  MAX_TEXT_CHARS,
};
