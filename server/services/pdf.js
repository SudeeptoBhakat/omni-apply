const { IS_SERVERLESS, serverlessChromiumOptions } = require('./browser');

const templates = {
  classic: require('../templates/classic'),
  compact: require('../templates/compact'),
  plain: require('../templates/plain'),
};

let browserPromise;

async function launchBrowser() {
  if (IS_SERVERLESS) {
    const mod = await import('puppeteer-core');
    const puppeteer = mod.default || mod;
    const { executablePath, args } = await serverlessChromiumOptions();
    return puppeteer.launch({
      executablePath,
      args,
      headless: 'shell',
    });
  }
  const mod = await import('puppeteer');
  const puppeteer = mod.default || mod;
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
}

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = launchBrowser();
  }
  return browserPromise;
}

function renderHtml(resume) {
  const fn = templates[resume?.template] || templates.classic;
  return fn(resume || {});
}

async function renderWithBrowser(browser, html) {
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'load' });
    const bytes = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', bottom: '15mm', left: '16mm', right: '16mm' },
    });
    return Buffer.from(bytes);
  } finally {
    await page.close();
  }
}

async function renderPdf(resume) {
  const html = renderHtml(resume);
  if (IS_SERVERLESS) {
    const browser = await launchBrowser();
    try {
      return await renderWithBrowser(browser, html);
    } finally {
      await browser.close().catch(() => {});
    }
  }
  const browser = await getBrowser();
  return renderWithBrowser(browser, html);
}

async function closeBrowser() {
  if (browserPromise) {
    const b = await browserPromise;
    browserPromise = null;
    await b.close();
  }
}

module.exports = { renderHtml, renderPdf, closeBrowser, templates };
