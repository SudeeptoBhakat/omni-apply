const IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);

let chromiumPromise;

async function getServerlessChromium() {
  if (!chromiumPromise) {
    chromiumPromise = Promise.resolve(require('@sparticuz/chromium')).then(
      (mod) => mod.default || mod
    );
  }
  return chromiumPromise;
}

async function serverlessChromiumOptions() {
  const chromium = await getServerlessChromium();
  const executablePath = await chromium.executablePath();
  return {
    executablePath,
    args: [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox'],
  };
}

module.exports = { IS_SERVERLESS, serverlessChromiumOptions };
