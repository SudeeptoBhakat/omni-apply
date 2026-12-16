const { flatten } = require('./guard');

const tokens = (text) =>
  new Set(String(text || '').toLowerCase().match(/[a-z0-9+#.]{2,}/g) || []);

function resumeToText(resume = {}) {
  const b = resume.basics || {};
  return [b.name, b.location, flatten(resume)].filter(Boolean).join(' ');
}

function coverage(keywords = [], resumeText = '') {
  const have = tokens(resumeText);
  const wanted = [
    ...new Set(
      (keywords || []).map((k) => String(k || '').toLowerCase().trim()).filter(Boolean)
    ),
  ];
  const matched = wanted.filter((k) => k.split(/\s+/).every((w) => have.has(w)));
  const missing = wanted.filter((k) => !matched.includes(k));
  return {
    score: wanted.length ? matched.length / wanted.length : 0,
    matched,
    missing,
  };
}

function summarizeChanges(base = {}, draft = {}) {
  const changes = [];
  const baseSkills = (base.skills || []).map((s) => String(s).trim());
  const draftSkills = (draft.skills || []).map((s) => String(s).trim());
  if (draftSkills.length && baseSkills.join('|') !== draftSkills.join('|')) {
    changes.push(`Skills reordered, ${draftSkills[0]} first`);
  }
  const baseExp = (base.experience || []).map((e) => e.company).join('|');
  const draftExp = (draft.experience || []).map((e) => e.company).join('|');
  if (draftExp && baseExp !== draftExp) {
    changes.push('Experience reordered by relevance');
  }
  const baseProj = (base.projects || []).map((p) => p.name).join('|');
  const draftProj = (draft.projects || []).map((p) => p.name).join('|');
  if (draftProj && baseProj !== draftProj) {
    changes.push('Projects reordered by relevance');
  }
  const baseSum = (base.basics?.summary || '').trim();
  const draftSum = (draft.basics?.summary || '').trim();
  if (baseSum === draftSum) {
    changes.push('Summary unchanged');
  } else {
    changes.push('Summary rephrased for role');
  }
  return changes;
}

module.exports = { coverage, resumeToText, summarizeChanges };
