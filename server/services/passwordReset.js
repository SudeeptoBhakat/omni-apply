const crypto = require('node:crypto');

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function createResetToken() {
  const rawToken = crypto.randomBytes(32).toString('hex');
  return {
    rawToken,
    tokenHash: hashResetToken(rawToken),
    expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
  };
}

function getClientBaseUrl() {
  const configured = (process.env.CLIENT_URL || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)[0];
  if (configured) return configured.replace(/\/+$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`.replace(/\/+$/, '');
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`.replace(/\/+$/, '');
  }
  return 'http://localhost:5173';
}

function buildResetUrl(rawToken) {
  return `${getClientBaseUrl()}/?resetToken=${encodeURIComponent(String(rawToken))}`;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[password-reset] Reset link for ${to}: ${resetUrl}`);
    } else {
      console.warn(
        '[password-reset] RESEND_API_KEY is not configured; password reset email was not sent.'
      );
    }
    return { delivered: false, provider: 'unconfigured' };
  }

  const from = (process.env.MAIL_FROM || '').trim() || 'OmniApply <onboarding@resend.dev>';
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(resetUrl);

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Reset your OmniApply password',
      text: [
        `Hi ${name || 'there'},`,
        '',
        'We received a request to reset your OmniApply password.',
        `Reset your password using this link (valid for 1 hour): ${resetUrl}`,
        '',
        'If you did not request this, you can safely ignore this email.',
      ].join('\n'),
      html: `<p>Hi ${safeName},</p><p>We received a request to reset your OmniApply password.</p><p><a href="${safeUrl}">Reset your password</a> (this link expires in 1 hour).</p><p>If you did not request this, you can safely ignore this email.</p>`,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Email provider error (${res.status}): ${detail.slice(0, 200)}`);
  }

  return { delivered: true, provider: 'resend' };
}

module.exports = {
  TOKEN_TTL_MS,
  hashResetToken,
  createResetToken,
  getClientBaseUrl,
  buildResetUrl,
  sendPasswordResetEmail,
};
