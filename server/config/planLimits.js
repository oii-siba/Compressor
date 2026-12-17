export const FREE_UNLIMITED_LIMITS = {
  maxBatchFiles: Number(process.env.FREE_MAX_BATCH_FILES) || 50,
  maxFileSizeMb: Number(process.env.FREE_MAX_FILE_SIZE_MB) || 100,
  dailyQuota: null,
  historyLimit: null,
  unlimited: true,
  videoCompression: true,
  customControls: true,
  advancedResolution: true,
  advancedConversion: true,
  priorityProcessing: true,
};

export const PLAN_LIMITS = {
  FREE: FREE_UNLIMITED_LIMITS,
  PRO: FREE_UNLIMITED_LIMITS,
};

export function isUserPro() {
  return false;
}

export function getLimitsForPlan() {
  return FREE_UNLIMITED_LIMITS;
}
