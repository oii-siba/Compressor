export const PLAN_LIMITS = {
  FREE: {
    maxBatchFiles: Number(process.env.FREE_MAX_BATCH_FILES) || 10,
    maxFileSizeMb: Number(process.env.FREE_MAX_FILE_SIZE_MB) || 25,
    dailyQuota: Number(process.env.FREE_DAILY_QUOTA) || 20,
    historyLimit: Number(process.env.FREE_HISTORY_LIMIT) || 25,
    videoCompression: false,
    customControls: false,
    advancedResolution: false,
    advancedConversion: false,
    priorityProcessing: false,
  },
  PRO: {
    maxBatchFiles: Number(process.env.PRO_MAX_BATCH_FILES) || 50,
    maxFileSizeMb: Number(process.env.PRO_MAX_FILE_SIZE_MB) || 100,
    dailyQuota: Number(process.env.PRO_DAILY_QUOTA) || 500,
    historyLimit: Number(process.env.PRO_HISTORY_LIMIT) || 1000,
    videoCompression: true,
    customControls: true,
    advancedResolution: true,
    advancedConversion: true,
    priorityProcessing: true,
  },
};

export function getLimitsForPlan(isPro) {
  return isPro ? PLAN_LIMITS.PRO : PLAN_LIMITS.FREE;
}
