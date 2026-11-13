'use strict';

const { randomBytes } = require('node:crypto');

const RESET_LIFETIME = 30 * 60_000;
const RESEND_INTERVAL = 2 * 60_000;
const INVALID_LINK = 'This reset link is invalid or has expired. Request a new link.';

module.exports = function mountPasswordReset({
  app, query, transaction, passwordHash, digest, asyncHandler, publicOrigin, requestLimit, resetLimit
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.PASSWORD_RESET_FROM?.trim();

  async function sendReset(email) {
    const now = Date.now();
    const token = randomBytes(32).toString('hex');
    const tokenHash = digest(token);
    const reserved = await query(`
      INSERT INTO zorvi_password_resets (user_id, token_hash, expires_at, sent_at)
      SELECT id, $2, $3, $4 FROM users WHERE email = $1
      ON CONFLICT (user_id) DO UPDATE SET
        token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at, sent_at = EXCLUDED.sent_at
      WHERE zorvi_password_resets.sent_at <= $5
      RETURNING user_id
    `, [email, tokenHash, now + RESET_LIFETIME, now, now - RESEND_INTERVAL]);
    if (!reserved.rowCount) return;

    const link = new URL('/reset-password', publicOrigin);
    link.hash = new URLSearchParams({ token }).toString();
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          from,
          to: [email],
          subject: 'Reset your Zorvi password',
          text: `A password reset was requested for your Zorvi account. Open the link below to choose a new password. This link expires in 30 minutes.\n\n${link.href}\n\nIf you did not request this, you can ignore this email.`
        })
      });
      await response.body?.cancel();
      if (response.ok) return;
      console.warn('Zorvi password reset email was rejected. Status:', response.status);
      await query('DELETE FROM zorvi_password_resets WHERE token_hash = $1', [tokenHash]);
    } catch {
      // An interrupted response can follow an accepted email. Keep its link usable.
      console.warn('Zorvi could not confirm delivery to its password reset email provider.');
    }
  }

  app.post('/api/auth/forgot-password', requestLimit, asyncHandler(async (req, res) => {
    const value = req.body?.email;
    if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (!apiKey || !from) {
      return res.status(503).json({ error: 'Password reset emails are currently unavailable. Please try again later.' });
    }

    // Respond before looking up the account or waiting on the mail provider.
    res.status(202).json({ accepted: true });
    void sendReset(value.trim().toLowerCase()).catch(() => {
      console.error('Zorvi could not prepare a password reset.');
    });
  }));

  app.post('/api/auth/reset-password', resetLimit, asyncHandler(async (req, res) => {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      return res.status(400).json({ error: INVALID_LINK });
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
    if (!userId) return res.status(400).json({ error: INVALID_LINK });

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
      await client.query('UPDATE users SET password_hash = $1, salt = $2 WHERE id = $3', [hash, salt, userId]);
      await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      return true;
    });
    if (!changed) return res.status(400).json({ error: INVALID_LINK });
    res.json({ success: true });
  }));

  return async function initPasswordReset() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_password_resets (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at BIGINT NOT NULL,
      sent_at BIGINT NOT NULL
    )`);
    await query('DELETE FROM zorvi_password_resets WHERE expires_at <= $1', [Date.now()]);
  };
};
