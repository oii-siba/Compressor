import express from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { ensureEntitlementUser, consumeRollingQuota } from '../config/store.js';
import { FREE_UNLIMITED_LIMITS } from '../config/planLimits.js';

const router = express.Router();

export function buildEntitlementPayload(user = {}) {
  return {
    plan: 'FREE',
    subscription_type: 'free',
    lifetime_access: false,
    unlimited: true,
    membership_status: user?.membership_status || 'active',
    limits: FREE_UNLIMITED_LIMITS,
    usage: {
      todayCount: 0,
      dailyQuota: null,
      remainingToday: null,
      limitReached: false,
      quotaRestored: false,
      resetAt: null,
      serverTime: new Date().toISOString(),
      totalFilesProcessed: user?.total_files_processed || 0,
      totalBytesProcessed: user?.total_bytes_processed || 0,
      compressionOps: user?.compression_ops || 0,
      conversionOps: user?.conversion_ops || 0,
      videoOps: user?.video_ops || 0,
      batchOps: user?.batch_ops || 0,
    },
    payments: [],
  };
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    return res.json(buildEntitlementPayload(user));
  } catch {
    // Optional backend stats should never block dashboard access with HTTP 500
    return res.json(buildEntitlementPayload({}));
  }
});

router.post('/check-quota', requireAuth, requireVerifiedEmail, async (req, res) => {
  try {
    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    return res.json(buildEntitlementPayload(user));
  } catch {
    return res.json(buildEntitlementPayload({}));
  }
});

router.post('/record-usage', requireAuth, requireVerifiedEmail, async (req, res) => {
  const count = Math.max(1, Number(req.body?.count) || 1);
  const bytes = Math.max(0, Number(req.body?.bytes) || 0);
  const operationType = ['compression', 'conversion', 'video'].includes(req.body?.operationType)
    ? req.body.operationType
    : 'compression';
  const isBatch = Boolean(req.body?.isBatch || count > 1);
  const operationId = typeof req.body?.operationId === 'string' ? req.body.operationId.trim() : '';

  try {
    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    const uid = user.uid || user.id;
    const updatedUser = await consumeRollingQuota(uid, {
      count,
      bytes,
      operationType,
      isBatch,
      operationId,
    });
    return res.json(buildEntitlementPayload(updatedUser || user));
  } catch {
    return res.json(buildEntitlementPayload({}));
  }
});

export default router;
