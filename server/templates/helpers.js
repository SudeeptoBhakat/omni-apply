const ESC_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);

const list = (items = []) => {
  const clean = (items || []).map((i) => String(i || '').trim()).filter(Boolean);
  if (!clean.length) return '';
  return `<ul>${clean.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
};

const row = (left, right) =>
  `<div class="row"><span>${esc(left)}</span><span>${esc(right)}</span></div>`;

const section = (title, body) =>
  body ? `<section><h2>${esc(title)}</h2>${body}</section>` : '';

function renderBody(r) {
  const b = r.basics || {};
  const contact = [b.email, b.phone, b.location, ...(b.links || [])]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .map(esc);

  const summary = b.summary ? `<p>${esc(b.summary)}</p>` : '';

  const experience = (r.experience || [])
    .map((e) => {
      const head = [e.role, e.company].filter(Boolean).join(', ');
      const dates = [e.from, e.to].filter(Boolean).join(' - ');
      return `<div class="item">${row(head, dates)}${list(e.points)}</div>`;
    })
    .join('');

  const projects = (r.projects || [])
    .map((p) => {
      const stack = (p.stack || []).filter(Boolean).join(', ');
      return `<div class="item">${row(p.name || '', stack)}${list(p.points)}</div>`;
    })
    .join('');

  const education = (r.education || [])
    .map((ed) => {
      const left = [ed.degree, ed.institute].filter(Boolean).join(', ');
      const dates = [ed.from, ed.to].filter(Boolean).join(' - ');
      const right = ed.score ? `${dates} (${ed.score})` : dates;
      return `<div class="item">${row(left, right)}</div>`;
    })
    .join('');

  const skills = (r.skills || []).map((s) => String(s || '').trim()).filter(Boolean);
  const certs = (r.certifications || [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);

  return `
    <header>
      <h1>${esc(b.name || '')}</h1>
      ${contact.length ? `<div class="contact">${contact.join(' | ')}</div>` : ''}
    </header>
    ${section('Summary', summary)}
    ${section('Experience', experience)}
    ${section('Projects', projects)}
    ${section('Education', education)}
    ${section('Skills', skills.length ? `<p>${skills.map(esc).join(', ')}</p>` : '')}
    ${section('Certifications', certs.length ? `<p>${certs.map(esc).join(', ')}</p>` : '')}
  `;
}

module.exports = { esc, list, row, section, renderBody };
