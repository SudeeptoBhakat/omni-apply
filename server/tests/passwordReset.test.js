const test = require('node:test');
const assert = require('node:assert');
const {
  TOKEN_TTL_MS,
  hashResetToken,
  createResetToken,
  getClientBaseUrl,
  buildResetUrl,
  sendPasswordResetEmail,
} = require('../services/passwordReset');

test('createResetToken returns raw token, sha256 hash, and 1-hour expiry', () => {
  const before = Date.now();
  const { rawToken, tokenHash, expiresAt } = createResetToken();
  const after = Date.now();

  assert.strictEqual(typeof rawToken, 'string');
  assert.strictEqual(rawToken.length, 64);
  assert.strictEqual(tokenHash, hashResetToken(rawToken));
  assert.notStrictEqual(tokenHash, rawToken);
  assert.ok(expiresAt instanceof Date);
  assert.ok(expiresAt.getTime() >= before + TOKEN_TTL_MS);
  assert.ok(expiresAt.getTime() <= after + TOKEN_TTL_MS);
});

test('createResetToken generates unique tokens on each call', () => {
  const first = createResetToken();
  const second = createResetToken();
  assert.notStrictEqual(first.rawToken, second.rawToken);
  assert.notStrictEqual(first.tokenHash, second.tokenHash);
});

test('buildResetUrl uses first CLIENT_URL entry and strips trailing slash', () => {
  const prevClientUrl = process.env.CLIENT_URL;
  try {
    process.env.CLIENT_URL = 'https://app.example.com/, https://other.example.com';
    assert.strictEqual(getClientBaseUrl(), 'https://app.example.com');
    assert.strictEqual(
      buildResetUrl('abc+123'),
      'https://app.example.com/?resetToken=abc%2B123'
    );
  } finally {
    if (prevClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = prevClientUrl;
  }
});

test('sendPasswordResetEmail returns delivered=false when RESEND_API_KEY is unset', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    delete process.env.RESEND_API_KEY;
    process.env.NODE_ENV = 'production';
    const result = await sendPasswordResetEmail({
      to: 'asha@example.com',
      name: 'Asha Roy',
      resetUrl: 'https://app.example.com/?resetToken=secret',
    });
    assert.deepStrictEqual(result, { delivered: false, provider: 'unconfigured' });
  } finally {
    if (prevKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test('sendPasswordResetEmail posts to Resend API when RESEND_API_KEY is configured', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.MAIL_FROM;
  const prevFetch = global.fetch;
  let captured = null;

  try {
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.MAIL_FROM = 'OmniApply <reset@example.com>';
    global.fetch = async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) };
      return { ok: true, status: 200, text: async () => '{"id":"msg_1"}' };
    };

    const result = await sendPasswordResetEmail({
      to: 'asha@example.com',
      name: 'Asha <Roy>',
      resetUrl: 'https://app.example.com/?resetToken=tok123',
    });

    assert.deepStrictEqual(result, { delivered: true, provider: 'resend' });
    assert.strictEqual(captured.url, 'https://api.resend.com/emails');
    assert.strictEqual(captured.options.headers.Authorization, 'Bearer re_test_key');
    assert.strictEqual(captured.body.from, 'OmniApply <reset@example.com>');
    assert.deepStrictEqual(captured.body.to, ['asha@example.com']);
    assert.ok(captured.body.text.includes('tok123'));
    assert.ok(captured.body.html.includes('Asha &lt;Roy&gt;'));
  } finally {
    global.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
    if (prevFrom === undefined) delete process.env.MAIL_FROM;
    else process.env.MAIL_FROM = prevFrom;
  }
});

test('sendPasswordResetEmail throws when provider returns non-OK status', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = global.fetch;
  try {
    process.env.RESEND_API_KEY = 're_test_key';
    global.fetch = async () => ({
      ok: false,
      status: 403,
      text: async () => 'Forbidden',
    });

    await assert.rejects(
      () =>
        sendPasswordResetEmail({
          to: 'asha@example.com',
          name: 'Asha Roy',
          resetUrl: 'https://app.example.com/?resetToken=tok123',
        }),
      /Email provider error \(403\)/
    );
  } finally {
    global.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});
