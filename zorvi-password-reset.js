'use strict';

const { createHmac, randomBytes, randomInt } = require('node:crypto');

const CODE_LIFETIME = 10 * 60_000;
const GRANT_LIFETIME = 10 * 60_000;
const RESEND_INTERVAL = 2 * 60_000;
const MAX_CODE_ATTEMPTS = 5;
const INVALID_CODE = 'This code is invalid, expired, or has reached its attempt limit.';
const INVALID_RESET = 'This reset session has expired or was already used. Request a new code.';

module.exports = function mountPasswordReset({
  app, query, transaction, passwordHash, digest, asyncHandler, publicOrigin, requestLimit, verifyLimit, resetLimit
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.PASSWORD_RESET_FROM?.trim();

  function normalizeEmail(value) {
    if (typeof value !== 'string' || value.length > 254) return '';
    const email = value.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
  }

  function hashCode(email, code) {
    return createHmac('sha256', apiKey).update('zorvi-reset-code\0').update(email).update('\0').update(code).digest('hex');
  }

  async function sendReset(email) {
    const now = Date.now();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const codeHash = hashCode(email, code);
    const reserved = await query(`
      INSERT INTO zorvi_password_resets (user_id, token_hash, expires_at, sent_at, code_hash, code_expires_at)
      SELECT id, $2, $3, $4, $5, $3 FROM users WHERE email = $1
      ON CONFLICT (user_id) DO UPDATE SET
        sent_at = EXCLUDED.sent_at, code_hash = EXCLUDED.code_hash,
        code_expires_at = EXCLUDED.code_expires_at, code_attempts = 0
      WHERE zorvi_password_resets.sent_at <= $6
      RETURNING user_id
    `, [email, digest(randomBytes(32)), now + CODE_LIFETIME, now, codeHash, now - RESEND_INTERVAL]);
    if (!reserved.rowCount) return;

    const link = new URL('/reset-password', publicOrigin).href;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          from,
          to: [email],
          subject: 'Your Zorvi password reset code',
          text: `Your Zorvi password reset code is ${code}.\n\nEnter it on the password reset page:\n${link}\n\nThis code expires in 10 minutes and can be used once.\n\nIf you did not request a password reset, you can ignore this email.`
        })
      });
      await response.body?.cancel();
      if (response.ok) return;
      console.warn('Zorvi password reset email was rejected. Status:', response.status);
      await query(
        'UPDATE zorvi_password_resets SET code_hash = NULL, code_expires_at = 0 WHERE user_id = $1 AND code_hash = $2 AND sent_at = $3',
        [reserved.rows[0].user_id, codeHash, now]
      );
    } catch {
      // An interrupted response can follow an accepted email. Keep its link usable.
      console.warn('Zorvi could not confirm delivery to its password reset email provider.');
    }
  }

  app.post('/api/auth/forgot-password', requestLimit, asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!apiKey || !from) {
      return res.status(503).json({ error: 'Password reset emails are currently unavailable. Please try again later.' });
    }

    // Respond before looking up the account or waiting on the mail provider.
    res.status(202).json({ accepted: true });
    void sendReset(email).catch(() => {
      console.error('Zorvi could not prepare a password reset.');
    });
  }));

  app.post('/api/auth/verify-reset-code', verifyLimit, asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = req.body?.code;
    if (!email || typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) {
      return res.status(400).json({ error: 'Enter your email and a six-digit code.' });
    }
    if (!apiKey) return res.status(503).json({ error: 'Password reset is currently unavailable.' });

    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    // Count guesses and consume a matching code in one atomic update.
    const result = await query(`
      UPDATE zorvi_password_resets AS reset SET
        code_attempts = reset.code_attempts + 1,
        code_hash = CASE WHEN reset.code_hash = $2 THEN NULL ELSE reset.code_hash END,
        token_hash = CASE WHEN reset.code_hash = $2 THEN $3 ELSE reset.token_hash END,
        expires_at = CASE WHEN reset.code_hash = $2 THEN $5 ELSE reset.expires_at END
      FROM users WHERE reset.user_id = users.id AND users.email = $1
        AND reset.code_hash IS NOT NULL AND reset.code_expires_at > $4 AND reset.code_attempts < $6
      RETURNING reset.token_hash = $3 AS verified
    `, [email, hashCode(email, code), digest(token), now, now + GRANT_LIFETIME, MAX_CODE_ATTEMPTS]);
    if (result.rows[0]?.verified !== true) return res.status(400).json({ error: INVALID_CODE });
    res.json({ token });
  }));

  app.post('/api/auth/reset-password', resetLimit, asyncHandler(async (req, res) => {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      return res.status(400).json({ error: INVALID_RESET, code: 'invalid_reset' });
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return res.status(400).json({ error: 'Choose a password with 12 to 128 characters.' });
    }

    const tokenHash = digest(token);
    const pending = await query(
      'SELECT user_id FROM zorvi_password_resets WHERE token_hash = $1 AND expires_at > $2',
      [tokenHash, Date.now()]
    );
    const userId = pending.rows[0]?.user_id;
    if (!userId) return res.status(400).json({ error: INVALID_RESET, code: 'invalid_reset' });

    const salt = randomBytes(16).toString('hex');
    const hash = await passwordHash(password, salt);
    const changed = await transaction(async client => {
      const account = await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
      if (!account.rowCount) return false;
      const claimed = await client.query(
        'DELETE FROM zorvi_password_resets WHERE user_id = $1 AND token_hash = $2 AND expires_at > $3',
        [userId, tokenHash, Date.now()]
      );
      if (!claimed.rowCount) return false;
      const updated = await client.query(
        'UPDATE users SET password_hash = $1, salt = $2 WHERE id = $3',
        [hash, salt, userId]
      );
      if (updated.rowCount !== 1) throw new Error('Password reset did not update the verified account.');
      await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      return true;
    });
    if (!changed) return res.status(400).json({ error: INVALID_RESET, code: 'invalid_reset' });
    res.json({ success: true });
  }));

  return async function initPasswordReset() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_password_resets (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at BIGINT NOT NULL,
      sent_at BIGINT NOT NULL
    )`);
    await query(`
      ALTER TABLE zorvi_password_resets
        ADD COLUMN IF NOT EXISTS code_hash TEXT,
        ADD COLUMN IF NOT EXISTS code_expires_at BIGINT NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS code_attempts INTEGER NOT NULL DEFAULT 0
    `);
    await query('DELETE FROM zorvi_password_resets WHERE expires_at <= $1 AND code_expires_at <= $1', [Date.now()]);
  };
};
