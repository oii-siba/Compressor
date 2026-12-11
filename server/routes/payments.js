import express from 'express';
import crypto from 'crypto';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import {
  activateLifetimePro,
  ensureEntitlementUser,
  getUserPayments,
} from '../config/store.js';

const router = express.Router();

const LIFETIME_PRICE_USD = 6.99;

function verifyWebhookSignature(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader || !rawBody) return false;

  // Support standard HMAC-SHA256 hex or "v1,<base64>" header formats
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const expectedB64 = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('base64');

  const candidates = signatureHeader
    .split(/[\s,]+/)
    .map((part) => part.replace(/^sha256=|^v1=/, '').trim())
    .filter(Boolean);

  for (const sig of candidates) {
    const sigBuf = Buffer.from(sig);
    const hexBuf = Buffer.from(expectedHex);
    const b64Buf = Buffer.from(expectedB64);
    if (
      (sigBuf.length === hexBuf.length && crypto.timingSafeEqual(sigBuf, hexBuf)) ||
      (sigBuf.length === b64Buf.length && crypto.timingSafeEqual(sigBuf, b64Buf))
    ) {
      return true;
    }
  }
  return false;
}

router.post('/create-checkout', requireAuth, requireVerifiedEmail, async (req, res) => {
  try {
    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });

    if (user.lifetime_access || user.plan === 'PRO') {
      return res.status(409).json({
        error: 'You already own Lifetime Pro access. One-time purchases cannot be charged twice.',
      });
    }

    const apiKey = process.env.DODO_PAYMENTS_API_KEY;
    const productId = process.env.DODO_PRODUCT_ID_LIFETIME;
    const webhookSecret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET;

    if (!apiKey || !productId || !webhookSecret) {
      return res.status(503).json({
        error:
          'Payment provider credentials are not configured yet. Set DODO_PAYMENTS_API_KEY, DODO_PAYMENTS_WEBHOOK_SECRET, and DODO_PRODUCT_ID_LIFETIME on the server.',
        missingCredentials: [
          !apiKey && 'DODO_PAYMENTS_API_KEY',
          !webhookSecret && 'DODO_PAYMENTS_WEBHOOK_SECRET',
          !productId && 'DODO_PRODUCT_ID_LIFETIME',
        ].filter(Boolean),
      });
    }

    const isLive = process.env.DODO_PAYMENTS_ENV === 'live';
    const apiBase = isLive ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com';
    const origin = req.headers.origin || 'http://localhost:5175';

    const response = await fetch(`${apiBase}/checkouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: {
          email: user.email,
          name: user.name,
        },
        billing_currency: 'USD',
        return_url: `${origin}/membership?payment=success`,
        metadata: {
          user_id: user.uid || user.id,
          email: user.email,
          plan: 'PRO',
          subscription_type: 'lifetime',
          expected_amount: String(LIFETIME_PRICE_USD),
        },
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.checkout_url) {
      return res.status(502).json({
        error: data.message || 'Unable to initialize checkout session with payment provider.',
      });
    }

    res.json({
      checkoutUrl: data.checkout_url,
      sessionId: data.session_id || data.id,
      amount: LIFETIME_PRICE_USD,
      currency: 'USD',
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Checkout initialization failed.' });
  }
});

router.post('/webhook', async (req, res) => {
  try {
    const secret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET;
    if (!secret) {
      return res.status(503).json({ error: 'Webhook secret is not configured.' });
    }

    const sigHeader =
      req.headers['webhook-signature'] ||
      req.headers['x-webhook-signature'] ||
      req.headers['dodo-signature'] ||
      '';

    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    if (!verifyWebhookSignature(rawBody, String(sigHeader), secret)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const event = req.body || {};
    const eventType = event.type || event.event_type;

    if (eventType !== 'payment.succeeded' && eventType !== 'checkout.completed') {
      return res.json({ received: true, ignored: true, eventType });
    }

    const payload = event.data || event;
    const status = (payload.status || 'succeeded').toLowerCase();
    if (status !== 'succeeded' && status !== 'paid' && status !== 'completed') {
      return res.json({ received: true, ignored: true, status });
    }

    const metadata = payload.metadata || {};
    const userId = metadata.user_id;
    const email = metadata.email || payload.customer?.email;
    const transactionId = payload.payment_id || payload.transaction_id || payload.id;

    if (!userId && !email) {
      return res.status(400).json({ error: 'Missing user identifier in webhook metadata.' });
    }
    if (!transactionId) {
      return res.status(400).json({ error: 'Missing transaction_id in webhook payload.' });
    }

    const rawAmount = Number(payload.total_amount ?? payload.amount ?? 699);
    const normalizedAmount = rawAmount >= 100 ? Number((rawAmount / 100).toFixed(2)) : rawAmount;
    const currency = String(payload.currency || 'USD').toUpperCase();

    if (currency !== 'USD' || Math.abs(normalizedAmount - LIFETIME_PRICE_USD) > 0.05) {
      return res.status(400).json({ error: 'Invalid payment amount or currency.' });
    }

    const activation = await activateLifetimePro({
      userId,
      email,
      transactionId,
      amount: LIFETIME_PRICE_USD,
      currency: 'USD',
      paymentStatus: 'succeeded',
      paymentProvider: 'dodo_payments',
    });

    res.json({
      received: true,
      activated: true,
      alreadyProcessed: activation.alreadyProcessed,
      transactionId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Webhook processing failed.' });
  }
});

router.get('/history', requireAuth, async (req, res) => {
  try {
    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    const payments = await getUserPayments(user.uid || user.id);
    res.json({ payments });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to fetch payment history.' });
  }
});

export default router;
