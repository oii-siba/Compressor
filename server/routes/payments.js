import express from 'express';
import crypto from 'crypto';
import DodoPayments from 'dodopayments';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import {
  activateLifetimePro,
  ensureEntitlementUser,
  getUserPayments,
} from '../config/store.js';

const router = express.Router();

const LIFETIME_PRICE_USD = 6.99;
const DEFAULT_PRODUCT_ID = 'pdt_0NtrvXQMWgS8xfiki0NQS';
const PRODUCTION_APP_URL = 'https://compressor-app-theta.vercel.app';

function getLifetimeProductId() {
  return (process.env.DODO_PRODUCT_ID_LIFETIME || DEFAULT_PRODUCT_ID).trim();
}

function getDodoClient() {
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || '').trim();
  const webhookKey = (process.env.DODO_PAYMENTS_WEBHOOK_SECRET || '').trim();
  const isLive = process.env.DODO_PAYMENTS_ENV === 'live';
  if (!apiKey) return null;
  return new DodoPayments({
    bearerToken: apiKey,
    environment: isLive ? 'live_mode' : 'test_mode',
    webhookKey: webhookKey || undefined,
  });
}

function verifyFallbackHmac(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader || !rawBody) return false;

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

function verifyAndParseWebhook(req, secret) {
  const rawBody = req.rawBody || JSON.stringify(req.body || {});
  const webhookId = req.headers['webhook-id'];
  const webhookTimestamp = req.headers['webhook-timestamp'];
  const webhookSignature = req.headers['webhook-signature'];

  // 1. Official Standard Webhooks verification via DodoPayments SDK
  if (webhookId && webhookTimestamp && webhookSignature) {
    try {
      const client = new DodoPayments({
        bearerToken: process.env.DODO_PAYMENTS_API_KEY || 'webhook_verify_only',
        environment: process.env.DODO_PAYMENTS_ENV === 'live' ? 'live_mode' : 'test_mode',
        webhookKey: secret,
      });
      return client.webhooks.unwrap(rawBody, {
        headers: {
          'webhook-id': String(webhookId),
          'webhook-timestamp': String(webhookTimestamp),
          'webhook-signature': String(webhookSignature),
        },
      });
    } catch {
      return null;
    }
  }

  // 2. Fallback HMAC-SHA256 verification over rawBody
  const sigHeader =
    webhookSignature ||
    req.headers['x-webhook-signature'] ||
    req.headers['dodo-signature'] ||
    '';
  if (!verifyFallbackHmac(rawBody, String(sigHeader), secret)) {
    return null;
  }
  return req.body || JSON.parse(rawBody);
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

    const apiKey = (process.env.DODO_PAYMENTS_API_KEY || '').trim();
    const webhookSecret = (process.env.DODO_PAYMENTS_WEBHOOK_SECRET || '').trim();
    const productId = getLifetimeProductId();

    if (!apiKey || !webhookSecret) {
      return res.status(503).json({
        error:
          'Payment provider credentials are not configured yet. Set DODO_PAYMENTS_API_KEY and DODO_PAYMENTS_WEBHOOK_SECRET on the server.',
        missingCredentials: [
          !apiKey && 'DODO_PAYMENTS_API_KEY',
          !webhookSecret && 'DODO_PAYMENTS_WEBHOOK_SECRET',
        ].filter(Boolean),
      });
    }

    const client = getDodoClient();
    const returnBase = (
      req.headers.origin ||
      process.env.APP_URL ||
      PRODUCTION_APP_URL
    )
      .trim()
      .replace(/\/$/, '');

    const session = await client.checkoutSessions.create({
      product_cart: [{ product_id: productId, quantity: 1 }],
      customer: {
        email: user.email,
        name: user.name,
      },
      billing_currency: 'USD',
      return_url: `${returnBase}/membership?payment=success`,
      metadata: {
        user_id: user.uid || user.id,
        email: user.email,
        product_id: productId,
        plan: 'PRO',
        subscription_type: 'lifetime',
        expected_amount: String(LIFETIME_PRICE_USD),
      },
    });

    if (!session?.checkout_url) {
      return res.status(502).json({
        error: 'Unable to initialize checkout session with Dodo Payments.',
      });
    }

    res.json({
      checkoutUrl: session.checkout_url,
      sessionId: session.session_id || session.id,
      productId,
      amount: LIFETIME_PRICE_USD,
      currency: 'USD',
    });
  } catch (err) {
    const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    res.status(status).json({ error: err.message || 'Checkout initialization failed.' });
  }
});

router.post('/webhook', async (req, res) => {
  try {
    const secret = (process.env.DODO_PAYMENTS_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      return res.status(503).json({ error: 'Webhook secret is not configured.' });
    }

    const event = verifyAndParseWebhook(req, secret);
    if (!event) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const eventType = event.type || event.event_type;
    if (eventType !== 'payment.succeeded' && eventType !== 'checkout.completed') {
      return res.json({ received: true, ignored: true, eventType });
    }

    const payload = event.data || event;
    const status = String(payload.status || 'succeeded').toLowerCase();
    if (status !== 'succeeded' && status !== 'paid' && status !== 'completed') {
      return res.json({ received: true, ignored: true, status });
    }

    const metadata = payload.metadata || {};
    const userId = metadata.user_id;
    const email = metadata.email || payload.customer?.email;
    const transactionId = payload.payment_id || payload.transaction_id || payload.id;
    const expectedProductId = getLifetimeProductId();
    const payloadProductId =
      payload.product_cart?.[0]?.product_id || metadata.product_id || expectedProductId;

    if (!userId && !email) {
      return res.status(400).json({ error: 'Missing user identifier in webhook metadata.' });
    }
    if (!transactionId) {
      return res.status(400).json({ error: 'Missing payment/transaction ID in webhook payload.' });
    }
    if (payloadProductId && payloadProductId !== expectedProductId) {
      return res.status(400).json({ error: 'Unexpected product ID in webhook payload.' });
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
      productId: payloadProductId,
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
      productId: payloadProductId,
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
