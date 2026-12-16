const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { renderPdf } = require('./pdf');
const { assertSafeUrl } = require('./ssrf');
const { IS_SERVERLESS, serverlessChromiumOptions } = require('./browser');

async function launchChromium() {
  if (IS_SERVERLESS) {
    const { executablePath, args } = await serverlessChromiumOptions();
    return chromium.launch({ headless: true, executablePath, args });
  }
  return chromium.launch({ headless: true });
}

const FIELD_MAP = [
  { re: /first\s*name/i, get: (b) => (b.name || '').split(' ')[0] || '' },
  { re: /last\s*name|surname/i, get: (b) => (b.name || '').split(' ').slice(1).join(' ') },
  { re: /full\s*name|^name$/i, get: (b) => b.name || '' },
  { re: /e-?mail/i, get: (b) => b.email || '' },
  { re: /phone|mobile/i, get: (b) => b.phone || '' },
];

async function applyToJob(job, resume) {
  await assertSafeUrl(job.url);
  const pdfPath = path.join(os.tmpdir(), `omniapply-${resume._id}-${Date.now()}.pdf`);
  await fs.writeFile(pdfPath, await renderPdf(resume));

  const browser = await launchChromium();
  const page = await browser.newPage();
  try {
    await page.goto(job.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await assertSafeUrl(page.url());

    if (await page.$('iframe[src*="captcha"], .g-recaptcha, .h-captcha')) {
      return { status: 'NEEDS_REVIEW', note: 'CAPTCHA present' };
    }

    const inputs = await page.$$(
      'form input[type="text"], form input[type="email"], form input[type="tel"], form input:not([type])'
    );
    let filled = 0;

    for (const input of inputs) {
      const label = await input.evaluate((el) => {
        const lbl = el.labels && el.labels[0] ? el.labels[0].innerText : '';
        return (lbl || el.placeholder || el.name || '').trim();
      });
      const rule = FIELD_MAP.find((r) => r.re.test(label));
      if (rule) {
        const val = rule.get(resume.basics || {});
        if (val) {
          await input.fill(val);
          filled++;
        }
      }
    }

    const upload = await page.$('form input[type="file"], input[type="file"]');
    if (!upload || filled < 2) {
      return { status: 'NEEDS_REVIEW', note: 'Form not recognised' };
    }

    await upload.setInputFiles(pdfPath);
    await Promise.all([
      page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {}),
      page.click('form button[type="submit"], form input[type="submit"]'),
    ]);
    return { status: 'APPLIED', note: 'Submitted' };
  } catch (e) {
    return { status: 'FAILED', note: e.message };
  } finally {
    await browser.close();
    await fs.unlink(pdfPath).catch(() => {});
  }
}

module.exports = { applyToJob };
