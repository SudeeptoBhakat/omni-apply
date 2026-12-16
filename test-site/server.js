const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const submissions = [];

const JOBS = {
  '1': {
    title: 'Junior Web Developer',
    company: 'Northwind Software',
    email: 'careers@northwind.example',
    description:
      'Northwind Software is hiring a Junior Web Developer. Required skills: JavaScript, React, HTML, CSS, Git, REST APIs. Nice to have: Node.js, MongoDB. You will build responsive web interfaces and connect them to JSON APIs.',
  },
  '2': {
    title: 'React Developer Intern',
    company: 'Brightlane Labs',
    email: 'hiring@brightlane.example',
    description:
      'Brightlane Labs seeks a React Developer Intern. Skills needed: React, JavaScript, Node.js, MongoDB, REST, Git. Responsibilities include building dashboard components, integrating REST endpoints, and writing clean React code.',
  },
  '3': {
    title: 'Backend Engineer, Node.js',
    company: 'Kiln Systems',
    email: 'jobs@kiln.example',
    description:
      'Kiln Systems is looking for a Backend Engineer, Node.js. Requirements: Node.js, Express, MongoDB, JavaScript, REST APIs, Docker, Git. You will design database schemas and build reliable API services.',
  },
};

function renderLayout(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; line-height: 1.5; color: #1a211f; }
    a { color: #0f6b5c; }
    .card { border: 1px solid #dfe4e2; border-radius: 6px; padding: 16px; margin-bottom: 14px; }
    label { display: block; margin-top: 12px; font-weight: 600; font-size: 14px; }
    input[type="text"], input[type="email"], input[type="tel"] { width: 100%; padding: 8px; margin-top: 4px; border: 1px solid #ccc; border-radius: 4px; }
    button { margin-top: 16px; padding: 10px 18px; background: #0f6b5c; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
  </style>
</head>
<body>${body}</body>
</html>`;
}

function createTestServer() {
  return http.createServer((req, res) => {
    const url = req.url.split('?')[0];

    if (url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('User-agent: *\nAllow: /careers\nAllow: /jobs\nDisallow: /private-careers\n');
    }

    if (url === '/careers') {
      const list = Object.entries(JOBS)
        .map(
          ([id, j]) =>
            `<div class="card"><h2><a href="/jobs/${id}">${j.title}</a></h2><p>${j.company} · <a href="mailto:${j.email}">${j.email}</a></p></div>`
        )
        .join('');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(
        renderLayout(
          'Careers — Local Test Site',
          `<h1>Open Positions</h1><p>Welcome to our local test careers portal.</p>${list}`
        )
      );
    }

    if (url === '/private-careers') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(renderLayout('Private Careers', '<h1>Private</h1><a href="/jobs/1">Job 1</a>'));
    }

    if (url === '/jobs/captcha') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(
        renderLayout(
          'Security Role (CAPTCHA)',
          `<h1>Security Analyst</h1>
           <p>Requires Node.js and security fundamentals.</p>
           <form method="post" action="/apply">
             <label>Full Name <input type="text" name="name" required /></label>
             <label>Email <input type="email" name="email" required /></label>
             <label>Phone <input type="tel" name="phone" required /></label>
             <label>Resume PDF <input type="file" name="resume" accept=".pdf" required /></label>
             <div class="g-recaptcha" data-sitekey="test-key">[CAPTCHA verification required]</div>
             <button type="submit">Submit application</button>
           </form>`
        )
      );
    }

    const jobMatch = url.match(/^\/jobs\/(\d+)$/);
    if (jobMatch && JOBS[jobMatch[1]]) {
      const job = JOBS[jobMatch[1]];
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(
        renderLayout(
          `${job.title} — ${job.company}`,
          `<h1>${job.title}</h1>
           <p><strong>${job.company}</strong> · Recruiter: <a href="mailto:${job.email}">${job.email}</a></p>
           <p>${job.description}</p>
           <hr />
           <h2>Apply for this role</h2>
           <form method="post" action="/apply" enctype="multipart/form-data">
             <input type="hidden" name="jobId" value="${jobMatch[1]}" />
             <label>Full Name <input type="text" name="name" placeholder="Full name" required /></label>
             <label>Email <input type="email" name="email" placeholder="Email address" required /></label>
             <label>Phone <input type="tel" name="phone" placeholder="Phone number" required /></label>
             <label>Resume (PDF) <input type="file" name="resume" accept=".pdf" required /></label>
             <button type="submit">Submit application</button>
           </form>`
        )
      );
    }

    if (url === '/apply' && req.method === 'POST') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks);
        const hasPdf = raw.includes(Buffer.from('%PDF-'));
        submissions.push({ at: new Date().toISOString(), bytes: raw.length, hasPdf });
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(
          renderLayout(
            'Application Received',
            `<h1>Application Received</h1><p>Thank you. PDF attached: ${hasPdf ? 'Yes' : 'No'} (${raw.length} bytes).</p>`
          )
        );
      });
      return;
    }

    if (url === '/submissions') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ count: submissions.length, submissions }));
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });
}

if (require.main === module) {
  const port = process.env.TEST_SITE_PORT || 4000;
  createTestServer().listen(port, () => {
    console.log(`Test site running on http://localhost:${port}`);
  });
}

module.exports = { createTestServer, submissions };
