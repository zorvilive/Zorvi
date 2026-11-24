'use strict';
// Zorvi voluntary, one-time support payments. Stripe-hosted Checkout only.
// Keys must be stored as private Render environment values, never in the browser.
const crypto = require('node:crypto');
const amounts = new Set([300, 500, 1000, 2000]);
const events = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed']);
const key = () => (process.env.STRIPE_RESTRICTED_KEY || process.env.STRIPE_SECRET_KEY || '').trim();
const ready = () => Boolean(key() && process.env.STRIPE_WEBHOOK_SECRET && /^https:\/\//.test(process.env.PUBLIC_ORIGIN || ''));
const re = /^cs_(test|live)_[A-Za-z0-9]+$/;

function verify(payload, header, secret, now = Math.floor(Date.now()/1000)) {
  if (!Buffer.isBuffer(payload) || typeof header !== 'string' || !secret) return false;
  const fields = header.split(',').map(v => v.trim().split('='));
  const stamp = fields.find(v => v[0] === 't')?.[1];
  if (!/^\d{10}$/.test(stamp || '') || Math.abs(Number(stamp) - now) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(stamp + '.').update(payload).digest();
  return fields.some(([type, hex]) => type === 'v1' && /^[0-9a-f]{64}$/i.test(hex || '') &&
    crypto.timingSafeEqual(expected, Buffer.from(hex, 'hex')));
}
async function request(path, options = {}) {
  if (!key()) throw new Error('Stripe not configured');
  const response = await fetch('https://api.stripe.com/v1' + path, {
    method: options.body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + key(), ...(options.body ? {'Content-Type':'application/x-www-form-urlencoded'} : {}) },
    body: options.body ? new URLSearchParams(options.body).toString() : undefined
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) {
    // Stripe validation errors only: no keys, request body or payment data.
    const d = value?.error || {};
    const clean = x => typeof x === 'string'
      ? x.slice(0, 350).replace(/(?:sk|rk)_(?:test|live)_[A-Za-z0-9]+|whsec_[A-Za-z0-9]+/g, '[redacted]')
      : undefined;
    console.error('Stripe API request rejected', JSON.stringify({
      status: response.status,
      type: clean(d.type),
      code: clean(d.code),
      param: clean(d.param),
      message: clean(d.message),
      requestId: clean(response.headers.get('request-id'))
    }));
    throw new Error('Stripe checkout temporarily unavailable');
  }
  return value;
}
function mountWebhook(app, express, query) {
  // MUST be mounted before express.json() to preserve raw request bytes.
  app.post('/api/stripe/tips/webhook', express.raw({type:'application/json', limit:'128kb'}), async (req,res) => {
    if (!verify(req.body, req.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET))
      return res.status(400).json({error:'Invalid Stripe signature'});
    let event;
    try {event = JSON.parse(req.body.toString('utf8'));} catch {return res.status(400).end();}
    if (!events.has(event?.type)) return res.json({received:true});
    const s = event?.data?.object;
    if (!re.test(s?.id || '') || s?.metadata?.zorvi_purpose !== 'support_tip') return res.json({received:true});
    const status = s.payment_status === 'paid' ? 'paid' :
      event.type === 'checkout.session.async_payment_failed' ? 'failed' : 'pending';
    try {
      await query(`INSERT INTO zorvi_stripe_support_tips (session_id,amount_cents,currency,payment_status)
        VALUES ($1,$2,$3,$4) ON CONFLICT (session_id) DO UPDATE SET
        payment_status=CASE WHEN zorvi_stripe_support_tips.payment_status='paid' THEN 'paid'
                            ELSE EXCLUDED.payment_status END,
        updated_at=NOW()`,[
        s.id, Number.isInteger(s.amount_total) ? s.amount_total : null,
        typeof s.currency === 'string' ? s.currency : null, status
      ]);
    } catch (err) {
      console.error('Stripe webhook database error:', err.message);
      return res.status(500).json({error:'Unable to store Stripe event'});
    }
    res.json({received:true});
  });
}
function mountCheckout(app, {limit,publicOrigin}) {
  app.get('/api/stripe/tips/config', (req,res) => res.set('Cache-Control','no-store').json({enabled:ready()}));
  app.post('/api/stripe/tips/checkout', limit('stripe-tips', 6, 60000), async (req,res) => {
    const amount = req.body?.amountCents;
    if (!Number.isInteger(amount) || !amounts.has(amount))
      return res.status(400).json({error:'Choose an available support amount.'});
    if (!ready()) return res.status(503).json({error:'Secure checkout has not been enabled.'});
    try {
      const tvReturn = req.body?.view === 'tv' ? '&view=tv' : '';
      const body = {
        mode:'payment',
        // Optional tips are not eligible digital products for Managed Payments.
        // Explicitly use standard Stripe Payments for this Checkout Session.
        'managed_payments[enabled]':'false',
        'line_items[0][price_data][currency]':'usd',
        'line_items[0][price_data][unit_amount]':String(amount),
        'line_items[0][price_data][product_data][name]':'Zorvi voluntary support tip',
        'line_items[0][quantity]':'1',
        'metadata[zorvi_purpose]':'support_tip',
        success_url:publicOrigin + '/support?status=success&session_id={CHECKOUT_SESSION_ID}' + tvReturn,
        cancel_url:publicOrigin + '/support?status=cancel' + tvReturn
      };
      const session = await request('/checkout/sessions',{body});
      const url = new URL(session.url || 'https://invalid.invalid');
      if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com') throw new Error('Unsafe checkout destination');
      res.set('Cache-Control','no-store').json({url:session.url});
    } catch (err) {
      console.error('Stripe checkout creation failed:', err.message);
      res.status(502).json({error:'Secure checkout is temporarily unavailable.'});
    }
  });
  app.get('/api/stripe/tips/status', limit('stripe-tips-status', 12, 60000), async (req,res) => {
    const id = req.query?.session_id;
    if (typeof id !== 'string' || id.length > 250 || !re.test(id))
      return res.status(400).json({error:'Invalid checkout session ID.'});
    if (!ready()) return res.status(503).json({error:'Secure checkout unavailable.'});
    try {
      const s = await request('/checkout/sessions/' + encodeURIComponent(id));
      res.set('Cache-Control','no-store').json({status:s?.metadata?.zorvi_purpose === 'support_tip' && s.payment_status === 'paid' ? 'paid' : 'pending'});
    } catch {res.status(502).json({error:'Could not verify payment.'});}
  });
}
async function initialize(query) {
  await query(`CREATE TABLE IF NOT EXISTS zorvi_stripe_support_tips (
    session_id TEXT PRIMARY KEY, amount_cents INTEGER, currency TEXT,
    payment_status TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
}
module.exports = {mountWebhook,mountCheckout,initialize,verify};
