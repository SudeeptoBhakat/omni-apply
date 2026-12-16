const { chromium } = require('playwright');
const { Job } = require('../models/Application');
const { assertSafeUrl } = require('./ssrf');
const { IS_SERVERLESS, serverlessChromiumOptions } = require('./browser');

async function launchChromium() {
  if (IS_SERVERLESS) {
    const { executablePath, args } = await serverlessChromiumOptions();
    return chromium.launch({ headless: true, executablePath, args });
  }
  return chromium.launch({ headless: true });
}

const JOB_LINK = /(job|career|opening|position|vacanc)/i;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const BOT_UA = 'OmniApplyBot/1.0 (academic project)';

async function allowed(url) {
  try {
    const { origin, pathname } = new URL(url);
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': BOT_UA },
    });
    if (!res.ok) return true;
    const text = await res.text();
    const rules = text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^disallow:/i.test(l))
      .map((l) => l.split(':').slice(1).join(':').trim())
      .filter(Boolean);
    return !rules.some((r) => pathname.startsWith(r));
  } catch {
    return true;
  }
}

function extractEmail(text = '') {
  const matches = String(text).match(EMAIL_RE) || [];
  return matches.find((e) => !e.endsWith('.png') && !e.endsWith('.jpg')) || '';
}

async function scanTarget(target) {
  await assertSafeUrl(target.careersUrl);
  if (!(await allowed(target.careersUrl))) {
    const err = new Error('Blocked by robots.txt');
    err.status = 403;
    throw err;
  }

  const browser = await launchChromium();
  const context = await browser.newContext({ userAgent: BOT_UA });
  const page = await context.newPage();
  const found = [];

  try {
    await page.goto(target.careersUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await assertSafeUrl(page.url());

    const links = await page.$$eval('a[href]', (as) =>
      as.map((a) => ({
        title: (a.innerText || '').trim(),
        href: a.href,
      }))
    );

    const seen = new Set();
    const candidates = links
      .filter((l) => {
        if (!l.href || l.href.startsWith('mailto:') || l.title.length <= 4) return false;
        if (!JOB_LINK.test(`${l.href} ${l.title}`)) return false;
        if (seen.has(l.href)) return false;
        seen.add(l.href);
        return true;
      })
      .slice(0, 25);

    for (const link of candidates) {
      if (await Job.exists({ target: target._id, url: link.href })) continue;
      await assertSafeUrl(link.href);
      await page.goto(link.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await assertSafeUrl(page.url());

      const { description, mailto } = await page.evaluate(() => {
        const mailLink = document.querySelector('a[href^="mailto:"]');
        const mail = mailLink ? mailLink.getAttribute('href').replace(/^mailto:/i, '').split('?')[0] : '';
        return {
          description: (document.body.innerText || '').slice(0, 8000),
          mailto: mail,
        };
      });

      const recruiterEmail =
        mailto || extractEmail(description) || target.recruiterEmail || '';

      const job = await Job.create({
        target: target._id,
        title: link.title,
        url: link.href,
        description,
        recruiterEmail,
      });
      found.push(job);
      await page.waitForTimeout(2000);
    }
  } finally {
    await browser.close();
  }

  target.lastScanAt = new Date();
  await target.save();
  return found;
}

module.exports = { allowed, scanTarget, BOT_UA };
