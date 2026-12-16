const norm = (s) => String(s || '').trim().toLowerCase();

function flatten(r = {}) {
  const b = r.basics || {};
  return [
    b.summary,
    ...(r.skills || []),
    ...(r.experience || []).flatMap((e) => [e.company, e.role, ...(e.points || [])]),
    ...(r.projects || []).flatMap((p) => [
      p.name,
      ...(p.stack || []),
      ...(p.points || []),
    ]),
    ...(r.education || []).flatMap((e) => [e.institute, e.degree, e.score]),
    ...(r.certifications || []),
  ]
    .filter(Boolean)
    .join(' ');
}

function checkSet(draftItems, baseItems, label, problems) {
  const baseSet = new Set((baseItems || []).map(norm).filter(Boolean));
  for (const raw of draftItems || []) {
    const val = String(raw || '').trim();
    if (val && !baseSet.has(norm(val))) {
      problems.push(`${label}: ${val}`);
    }
  }
}

function findInvented(original = {}, tailored = {}) {
  const problems = [];

  // 1. Name and contact details must remain unchanged
  const ob = original.basics || {};
  const tb = tailored.basics || {};
  for (const field of ['name', 'email', 'phone', 'location']) {
    if (norm(tb[field]) !== norm(ob[field])) {
      problems.push(`contact: ${field}`);
    }
  }
  const origLinks = (ob.links || []).map(norm).filter(Boolean);
  const tailLinks = (tb.links || []).map(norm).filter(Boolean);
  if (
    origLinks.length !== tailLinks.length ||
    tailLinks.some((l) => !origLinks.includes(l))
  ) {
    problems.push('contact: links');
  }

  // 2. Skills, certifications
  checkSet(tailored.skills, original.skills, 'skill', problems);
  checkSet(tailored.certifications, original.certifications, 'certification', problems);

  // 3. Employers
  checkSet(
    (tailored.experience || []).map((e) => e.company),
    (original.experience || []).map((e) => e.company),
    'employer',
    problems
  );

  // 4. Education (degrees & institutes)
  checkSet(
    (tailored.education || []).map((e) => e.degree),
    (original.education || []).map((e) => e.degree),
    'degree',
    problems
  );
  checkSet(
    (tailored.education || []).map((e) => e.institute),
    (original.education || []).map((e) => e.institute),
    'institute',
    problems
  );

  // 5. Projects & project technologies
  checkSet(
    (tailored.projects || []).map((p) => p.name),
    (original.projects || []).map((p) => p.name),
    'project',
    problems
  );
  const origTech = (original.projects || []).flatMap((p) => p.stack || []);
  const tailTech = (tailored.projects || []).flatMap((p) => p.stack || []);
  checkSet(tailTech, origTech, 'project tech', problems);

  // 6. Numbers
  const baseNumbers = new Set(flatten(original).match(/\d+(\.\d+)?/g) || []);
  const draftNumbers = flatten(tailored).match(/\d+(\.\d+)?/g) || [];
  for (const n of draftNumbers) {
    if (!baseNumbers.has(n)) {
      problems.push(`number: ${n}`);
    }
  }

  return [...new Set(problems)];
}

module.exports = { findInvented, flatten };
