let audioCtx = null;
let tapBuffer = null;
let lastPlayedAt = 0;
let isSoundEnabled = true;

export function setSoundEnabled(enabled) {
  isSoundEnabled = Boolean(enabled);
}

export function getSoundEnabled() {
  return isSoundEnabled;
}

function createTapBuffer(ctx) {
  const sampleRate = ctx.sampleRate;
  const duration = 0.028; // 28ms crisp subtle tap
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const progress = i / length;
    // Soft exponential decay envelope at ~16% peak amplitude
    const env = Math.pow(1 - progress, 2.4) * 0.16;
    const freq = 640 - 320 * progress;
    data[i] = Math.sin(2 * Math.PI * freq * t) * env;
  }
  return buffer;
}

/**
 * Plays a single, consistent, low-volume UI tap sound using a reusable AudioBuffer.
 * Never plays on page load, programmatic clicks, or when disabled.
 */
export function playNavTapSound() {
  if (typeof window === 'undefined' || !isSoundEnabled) return;

  const now = performance.now();
  if (now - lastPlayedAt < 55) return;
  lastPlayedAt = now;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (!tapBuffer) {
      tapBuffer = createTapBuffer(audioCtx);
    }

    const source = audioCtx.createBufferSource();
    source.buffer = tapBuffer;
    source.connect(audioCtx.destination);
    source.start();
  } catch {
    // Ignore audio restrictions gracefully
  }
}

export const playGlobalClickSound = playNavTapSound;
