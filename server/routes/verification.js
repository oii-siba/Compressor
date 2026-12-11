import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  consumeVerificationToken,
  createVerificationToken,
  ensureEntitlementUser,
  markUserEmailVerified,
} from '../config/store.js';
import {
  generateVerificationTokenValue,
  hashVerificationToken,
  sendVerificationEmailViaResend,
} from '../services/emailVerification.js';

const router = express.Router();

const COOLDOWN_MS = 60 * 1000; // 60s between successful verification emails
const WINDOW_MS = 15 * 60 * 1000; // 15-minute sliding window
const MAX_PER_WINDOW = 5;

const inFlightByUser = new Set();
const sendHistoryByUser = new Map();

function resolveAppBaseUrl(req) {
  const configured = (process.env.APP_URL || process.env.PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  const origin = req.headers.origin ? String(req.headers.origin).replace(/\/$/, '') : '';
  // In local dev, prefer the browser's active localhost origin (e.g. :5173 or :5174)
  if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) && (!configured || /localhost|127\.0\.0\.1/i.test(configured))) {
    return origin;
  }
  if (configured) return configured;
  if (origin) return origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5174';
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  return `${proto}://${host}`;
}

function getRateLimitStatus(userId, nowMs = Date.now()) {
  const prev = (sendHistoryByUser.get(userId) || []).filter((ts) => nowMs - ts < WINDOW_MS);
  sendHistoryByUser.set(userId, prev);

  const lastSent = prev[prev.length - 1] || 0;
  if (lastSent && nowMs - lastSent < COOLDOWN_MS) {
    const waitSec = Math.ceil((COOLDOWN_MS - (nowMs - lastSent)) / 1000);
    return { blocked: true, waitSec, reason: 'cooldown' };
  }
  if (prev.length >= MAX_PER_WINDOW) {
    const oldest = prev[0];
    const waitSec = Math.ceil((WINDOW_MS - (nowMs - oldest)) / 1000);
    return { blocked: true, waitSec, reason: 'window' };
  }
  return { blocked: false, waitSec: 0 };
}

function recordSuccessfulSend(userId, nowMs = Date.now()) {
  const prev = (sendHistoryByUser.get(userId) || []).filter((ts) => nowMs - ts < WINDOW_MS);
  prev.push(nowMs);
  sendHistoryByUser.set(userId, prev);
}

router.get('/status', requireAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    let user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    if (req.user.emailVerified && !user.email_verified) {
      user = await markUserEmailVerified(user.id);
    }
    res.json({
      emailVerified: Boolean(user.email_verified || req.user.emailVerified),
      emailVerifiedAt: user.email_verified_at || null,
      email: user.email,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Unable to check verification status.' });
  }
});

router.post('/resend', requireAuth, async (req, res) => {
  const authUid = req.user.uid || req.user.id;
  if (inFlightByUser.has(authUid)) {
    return res.status(429).json({
      code: 'IN_FLIGHT',
      error: 'Verification email request is already in progress. Please wait.',
    });
  }

  inFlightByUser.add(authUid);
  try {
    let user = await ensureEntitlementUser({
      uid: authUid,
      email: req.user.email,
      name: req.user.name,
    });
    const uid = user.uid || user.id;

    if (req.user.emailVerified && !user.email_verified) {
      user = await markUserEmailVerified(user.id);
    }
    if (user.email_verified) {
      return res.json({
        alreadyVerified: true,
        emailVerified: true,
        message: 'Your email address is already verified.',
      });
    }

    const rate = getRateLimitStatus(uid);
    if (rate.blocked) {
      console.warn(`[EmailVerification] Rate-limit triggered for user=${uid} (${rate.reason}, wait=${rate.waitSec}s)`);
      res.setHeader('Retry-After', String(rate.waitSec));
      return res.status(429).json({
        code: 'RATE_LIMITED',
        retryAfterSeconds: rate.waitSec,
        error: `Too many requests. Please wait ${rate.waitSec}s before trying again.`,
      });
    }

    const rawToken = generateVerificationTokenValue();
    const tokenHash = hashVerificationToken(rawToken);
    const { expiresAt } = await createVerificationToken({
      userId: uid,
      email: user.email,
      tokenHash,
    });
    console.info(`[EmailVerification] Token created for user=${uid}, prefix=${rawToken.slice(0, 8)}..., expires=${expiresAt}`);

    const baseUrl = resolveAppBaseUrl(req);
    const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;

    const { emailId } = await sendVerificationEmailViaResend({
      toEmail: user.email,
      userName: user.name,
      verifyUrl,
    });

    recordSuccessfulSend(uid);

    res.json({
      ok: true,
      emailId,
      cooldownSeconds: Math.round(COOLDOWN_MS / 1000),
      message: 'Verification email sent successfully. Please check your inbox and Spam folder.',
    });
  } catch (err) {
    const status = err.statusCode || 500;
    if (err.code === 'PROVIDER_RATE_LIMIT') {
      res.setHeader('Retry-After', '60');
    }
    res.status(status).json({
      code: err.code || 'VERIFICATION_SEND_FAILED',
      error: err.message || 'Email provider temporarily unavailable. Please try again later.',
    });
  } finally {
    inFlightByUser.delete(authUid);
  }
});

router.post('/verify', async (req, res) => {
  try {
    const rawToken = String(req.body?.token || req.query?.token || '').trim();
    if (!rawToken || rawToken.length < 32) {
      return res.status(400).json({ error: 'Invalid verification token.' });
    }
    const tokenHash = hashVerificationToken(rawToken);
    const result = await consumeVerificationToken(tokenHash);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    console.info(`[EmailVerification] Verified account user=${result.user.uid || result.user.id}`);
    res.json({
      verified: true,
      emailVerified: true,
      email: result.user.email,
      emailVerifiedAt: result.user.email_verified_at,
      message: 'Email verified successfully! Your account is now verified.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Unable to verify email token.' });
  }
});

export default router;
