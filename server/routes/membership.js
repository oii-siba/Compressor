import express from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import {
  consumeRollingQuota,
  ensureEntitlementUser,
  getRollingQuotaStatus,
  getUserPayments,
} from '../config/store.js';
import { getLimitsForPlan } from '../config/planLimits.js';

const router = express.Router();

export function buildEntitlementPayload(user, payments = [], quotaStatus = null) {
  const isPro = Boolean(user.lifetime_access || user.plan === 'PRO');
  const limits = getLimitsForPlan(isPro);
  const usedInWindow = quotaStatus?.usedInWindow ?? 0;
  const remainingToday = isPro ? null : Math.max(0, limits.dailyQuota - usedInWindow);

  return {
    plan: isPro ? 'PRO' : 'FREE',
    subscription_type: isPro ? 'lifetime' : 'free',
    lifetime_access: isPro,
    membership_status: user.membership_status || 'active',
    limits: isPro ? { ...limits, dailyQuota: null } : limits,
    usage: {
      todayCount: usedInWindow,
      dailyQuota: isPro ? null : limits.dailyQuota,
      remainingToday,
      limitReached: isPro ? false : remainingToday === 0,
      quotaRestored: isPro ? false : Boolean(quotaStatus?.quotaRestored),
      resetAt: isPro ? null : quotaStatus?.resetAt || null,
      serverTime: quotaStatus?.serverTime || new Date().toISOString(),
      totalFilesProcessed: user.total_files_processed || 0,
      totalBytesProcessed: user.total_bytes_processed || 0,
      compressionOps: user.compression_ops || 0,
      conversionOps: user.conversion_ops || 0,
      videoOps: user.video_ops || 0,
      batchOps: user.batch_ops || 0,
    },
    payments,
  };
}

function validatePlanConstraints({
  isPro,
  limits,
  count,
  maxSingleFileBytes,
  operationType,
  usesAdvanced,
  quotaStatus,
}) {
  if (operationType === 'video' && !limits.videoCompression) {
    return {
      status: 403,
      body: {
        code: 'PRO_REQUIRED',
        feature: 'Video Compression',
        error: 'Video compression is a Lifetime Pro feature ($6.99 one-time payment).',
      },
    };
  }

  if (usesAdvanced && !limits.customControls) {
    return {
      status: 403,
      body: {
        code: 'PRO_REQUIRED',
        feature: 'Advanced Compression Controls',
        error: 'Advanced compression & conversion controls require Lifetime Pro ($6.99 one-time).',
      },
    };
  }

  if (count > limits.maxBatchFiles) {
    return {
      status: 403,
      body: {
        code: 'BATCH_LIMIT_EXCEEDED',
        feature: `Batch Processing (up to ${limits.maxBatchFiles} files)`,
        error: `Your ${isPro ? 'Pro' : 'Free'} plan allows up to ${limits.maxBatchFiles} files per batch.`,
      },
    };
  }

  const maxBytesAllowed = limits.maxFileSizeMb * 1024 * 1024;
  if (maxSingleFileBytes > maxBytesAllowed) {
    return {
      status: 403,
      body: {
        code: 'FILE_SIZE_EXCEEDED',
        feature: `${limits.maxFileSizeMb} MB File Size Limit`,
        error: `File exceeds the ${limits.maxFileSizeMb} MB limit on your ${isPro ? 'Pro' : 'Free'} plan.`,
      },
    };
  }

  if (!isPro && quotaStatus && quotaStatus.usedInWindow + count > limits.dailyQuota) {
    return {
      status: 429,
      body: {
        code: 'QUOTA_EXCEEDED',
        feature: 'Daily Processing Limit',
        limitReached: true,
        resetAt: quotaStatus.resetAt,
        serverTime: quotaStatus.serverTime,
        remainingToday: quotaStatus.remaining,
        error:
          'Daily Limit Reached. You have used all 20 processing operations. Your daily quota will reset automatically after 24 hours.',
      },
    };
  }

  return null;
}

router.get('/', requireAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    const uid = user.uid || user.id;
    const isPro = Boolean(user.lifetime_access || user.plan === 'PRO');
    const limits = getLimitsForPlan(isPro);
    const [payments, quotaStatus] = await Promise.all([
      getUserPayments(uid),
      getRollingQuotaStatus(uid, { dailyQuota: limits.dailyQuota }),
    ]);
    res.json(buildEntitlementPayload(user, payments, quotaStatus));
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load membership.' });
  }
});

router.post('/check-quota', requireAuth, requireVerifiedEmail, async (req, res) => {
  try {
    const count = Math.max(1, Number(req.body?.count) || 1);
    const maxSingleFileBytes = Math.max(0, Number(req.body?.maxSingleFileBytes) || 0);
    const operationType = ['compression', 'conversion', 'video'].includes(req.body?.operationType)
      ? req.body.operationType
      : 'compression';
    const usesAdvanced = Boolean(req.body?.usesAdvanced);

    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    const uid = user.uid || user.id;
    const isPro = Boolean(user.lifetime_access || user.plan === 'PRO');
    const limits = getLimitsForPlan(isPro);
    const quotaStatus = await getRollingQuotaStatus(uid, { dailyQuota: limits.dailyQuota });

    const violation = validatePlanConstraints({
      isPro,
      limits,
      count,
      maxSingleFileBytes,
      operationType,
      usesAdvanced,
      quotaStatus,
    });
    if (violation) {
      return res.status(violation.status).json(violation.body);
    }

    const payments = await getUserPayments(uid);
    res.json(buildEntitlementPayload(user, payments, quotaStatus));
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to validate quota.' });
  }
});

router.post('/record-usage', requireAuth, requireVerifiedEmail, async (req, res) => {
  try {
    const count = Math.max(1, Number(req.body?.count) || 1);
    const bytes = Math.max(0, Number(req.body?.bytes) || 0);
    const maxSingleFileBytes = Math.max(0, Number(req.body?.maxSingleFileBytes) || 0);
    const operationType = ['compression', 'conversion', 'video'].includes(req.body?.operationType)
      ? req.body.operationType
      : 'compression';
    const isBatch = Boolean(req.body?.isBatch || count > 1);
    const usesAdvanced = Boolean(req.body?.usesAdvanced);
    const operationId = typeof req.body?.operationId === 'string' ? req.body.operationId.trim() : '';

    const user = await ensureEntitlementUser({
      uid: req.user.uid || req.user.id,
      email: req.user.email,
      name: req.user.name,
    });
    const uid = user.uid || user.id;
    const isPro = Boolean(user.lifetime_access || user.plan === 'PRO');
    const limits = getLimitsForPlan(isPro);

    const preViolation = validatePlanConstraints({
      isPro,
      limits,
      count,
      maxSingleFileBytes,
      operationType,
      usesAdvanced,
      quotaStatus: null,
    });
    if (preViolation) {
      return res.status(preViolation.status).json(preViolation.body);
    }

    const result = await consumeRollingQuota({
      userId: uid,
      operationId,
      operationType,
      slots: count,
      bytes,
      isBatch,
      dailyQuota: limits.dailyQuota,
      bypassQuota: isPro,
    });

    if (!result.allowed) {
      return res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        feature: 'Daily Processing Limit',
        limitReached: true,
        resetAt: result.quotaStatus.resetAt,
        serverTime: result.quotaStatus.serverTime,
        remainingToday: result.quotaStatus.remaining,
        error:
          'Daily Limit Reached. You have used all 20 processing operations. Your daily quota will reset automatically after 24 hours.',
      });
    }

    const payments = await getUserPayments(uid);
    res.json({
      ...buildEntitlementPayload(result.user || user, payments, result.quotaStatus),
      alreadyRecorded: Boolean(result.alreadyRecorded),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to record usage.' });
  }
});

export default router;
