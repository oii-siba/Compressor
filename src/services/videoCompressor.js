let ffmpegInstance = null;
let ffmpegLoaded = false;
let activeAbortFlag = false;

const CORE_VERSION = '0.12.6';
const CORE_BASE_URL = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/esm`;

export function checkVideoCapabilities(fileSizeBytes = 0) {
  const hasWasm = typeof WebAssembly !== 'undefined';
  const deviceMemoryGb =
    typeof navigator !== 'undefined' && navigator.deviceMemory
      ? navigator.deviceMemory
      : null;

  const sizeMb = fileSizeBytes / (1024 * 1024);
  const hardLimitMb = deviceMemoryGb && deviceMemoryGb <= 2 ? 250 : 500;
  const warnThresholdMb = deviceMemoryGb && deviceMemoryGb <= 4 ? 75 : 150;

  return {
    supported: hasWasm,
    deviceMemoryGb,
    isTooLarge: sizeMb > hardLimitMb,
    shouldWarnLarge: sizeMb > warnThresholdMb && sizeMb <= hardLimitMb,
    hardLimitMb,
    sizeMb,
  };
}

function mapVideoError(err) {
  const msg = (err?.message || String(err || '')).toLowerCase();
  if (activeAbortFlag || msg.includes('terminated')) {
    return 'Video compression was cancelled.';
  }
  if (msg.includes('out of memory') || msg.includes('oom') || msg.includes('memory')) {
    return 'Browser ran out of memory while processing this video. Try 720p or 480p resolution with Balanced or High compression.';
  }
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed to import')) {
    return 'Could not download the FFmpeg WebAssembly engine. Check your internet connection and try again.';
  }
  if (msg.includes('invalid data') || msg.includes('moov atom') || msg.includes('codec')) {
    return 'This video file appears corrupted or uses an unsupported codec.';
  }
  return err?.message || 'Video compression failed. Please try safer settings (480p / Balanced).';
}

export function cancelVideoCompression() {
  activeAbortFlag = true;
  if (ffmpegInstance) {
    try {
      ffmpegInstance.terminate();
    } catch {
      // Ignore worker termination errors
    }
    ffmpegInstance = null;
    ffmpegLoaded = false;
  }
}

async function getFFmpeg(onStatus) {
  if (ffmpegInstance && ffmpegLoaded) {
    return ffmpegInstance;
  }

  onStatus({ phase: 'initializing', message: 'Loading FFmpeg WebAssembly engine...', progress: null });

  const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/util'),
  ]);

  const ffmpeg = new FFmpeg();

  const coreURL = await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.js`, 'text/javascript');
  const wasmURL = await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm');

  await ffmpeg.load({ coreURL, wasmURL });

  ffmpegInstance = ffmpeg;
  ffmpegLoaded = true;
  return ffmpeg;
}

function getPresetCrf(preset, customCrf) {
  if (preset === 'low') return 22;
  if (preset === 'high') return 34;
  if (preset === 'custom') return Number(customCrf) || 28;
  return 28; // balanced
}

function getScaleFilter(resolution) {
  // Never upscale beyond original dimensions; preserve aspect ratio; ensure even height (-2)
  switch (resolution) {
    case '1080p':
      return "scale='min(iw,1920)':-2";
    case '720p':
      return "scale='min(iw,1280)':-2";
    case '480p':
      return "scale='min(iw,854)':-2";
    default:
      return "scale='trunc(iw/2)*2':'trunc(ih/2)*2'";
  }
}

export async function compressVideoLocally(file, options = {}, onProgress) {
  activeAbortFlag = false;
  const startedAt = Date.now();

  const caps = checkVideoCapabilities(file.size);
  if (!caps.supported) {
    throw new Error('WebAssembly is not supported in this browser.');
  }
  if (caps.isTooLarge) {
    throw new Error(
      `This file (${caps.sizeMb.toFixed(0)} MB) exceeds your browser's safe memory limit (${caps.hardLimitMb} MB). Try trimming the video or using a smaller file.`
    );
  }

  const preset = options.preset || 'balanced';
  const resolution = options.resolution || 'original';
  const outputFormat = (options.outputFormat || 'mp4').toLowerCase();
  const crf = getPresetCrf(preset, options.crf);
  const audioBitrate = options.audioBitrate || '128k';
  const fps = options.fps && options.fps !== 'original' ? String(options.fps) : null;

  const inputExt = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'mp4';
  const inName = `input_${Date.now()}.${inputExt}`;
  const outExt = outputFormat === 'webm' ? 'webm' : 'mp4';
  const outName = `output_${Date.now()}.${outExt}`;

  let ffmpeg;
  let progressHandler;

  try {
    ffmpeg = await getFFmpeg(onProgress);
    if (activeAbortFlag) throw new Error('terminated');

    onProgress({
      phase: 'encoding',
      message: 'Reading video into local memory...',
      progress: null,
      elapsedMs: Date.now() - startedAt,
    });

    const { fetchFile } = await import('@ffmpeg/util');
    await ffmpeg.writeFile(inName, await fetchFile(file));
    if (activeAbortFlag) throw new Error('terminated');

    progressHandler = ({ progress }) => {
      if (activeAbortFlag) return;
      const elapsedMs = Date.now() - startedAt;
      const valid = Number.isFinite(progress) && progress >= 0 && progress <= 1;
      const pct = valid ? Math.min(99, Math.max(0, Math.round(progress * 100))) : null;

      let etaMs = null;
      if (valid && progress >= 0.05 && progress < 0.99) {
        const totalEstimated = elapsedMs / progress;
        etaMs = Math.max(0, Math.round(totalEstimated - elapsedMs));
      }

      onProgress({
        phase: 'encoding',
        message: 'Compressing video locally...',
        progress: pct,
        elapsedMs,
        etaMs,
      });
    };

    ffmpeg.on('progress', progressHandler);

    const args = ['-i', inName];
    args.push('-vf', getScaleFilter(resolution));

    if (fps) {
      args.push('-r', fps);
    }

    const targetBytes =
      options.targetBytes && Number(options.targetBytes) > 0 ? Number(options.targetBytes) : null;
    const durationSec =
      options.durationSeconds && Number(options.durationSeconds) > 0
        ? Number(options.durationSeconds)
        : null;

    let targetVideoKbps = null;
    if (targetBytes && durationSec) {
      const audioKbps = parseInt(audioBitrate, 10) || 128;
      const totalKbps = Math.floor((targetBytes * 8) / durationSec / 1000);
      targetVideoKbps = Math.max(100, totalKbps - audioKbps);
    }

    if (outExt === 'webm') {
      args.push(
        '-c:v', 'libvpx',
        ...(targetVideoKbps
          ? ['-b:v', `${targetVideoKbps}k`, '-maxrate', `${Math.round(targetVideoKbps * 1.25)}k`, '-bufsize', `${targetVideoKbps * 2}k`]
          : ['-crf', String(crf), '-b:v', '0']),
        '-c:a', 'libvorbis',
        '-b:a', audioBitrate
      );
    } else {
      args.push(
        '-c:v', 'libx264',
        ...(targetVideoKbps
          ? ['-b:v', `${targetVideoKbps}k`, '-maxrate', `${Math.round(targetVideoKbps * 1.2)}k`, '-bufsize', `${targetVideoKbps * 2}k`]
          : ['-crf', String(crf)]),
        '-preset', 'veryfast',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-c:a', 'aac',
        '-b:a', audioBitrate
      );
    }

    args.push('-y', outName);

    const exitCode = await ffmpeg.exec(args);
    if (activeAbortFlag) throw new Error('terminated');
    if (exitCode !== 0) {
      throw new Error('FFmpeg exited with an encoding error. Try MP4 output or Balanced preset.');
    }

    const data = await ffmpeg.readFile(outName);
    const mime = outExt === 'webm' ? 'video/webm' : 'video/mp4';
    const blob = new Blob([data.buffer], { type: mime });

    const baseName = file.name.replace(/\.[^/.]+$/, '');
    const durationMs = Date.now() - startedAt;

    return {
      originalName: file.name,
      processedName: `${baseName}-compressed.${outExt}`,
      originalSize: file.size,
      finalSize: blob.size,
      spaceSaved: Math.max(0, file.size - blob.size),
      compressionPercentage:
        file.size > 0
          ? Math.max(0, Math.round(((file.size - blob.size) / file.size) * 100))
          : 0,
      outputFormat: outExt.toUpperCase(),
      durationMs,
      blob,
      downloadUrl: URL.createObjectURL(blob),
    };
  } catch (err) {
    throw new Error(mapVideoError(err));
  } finally {
    if (ffmpeg && progressHandler) {
      try {
        ffmpeg.off('progress', progressHandler);
      } catch {
        // Ignore listener removal errors
      }
    }
    if (ffmpeg && !activeAbortFlag) {
      try {
        await ffmpeg.deleteFile(inName);
      } catch {
        // Ignore virtual FS cleanup
      }
      try {
        await ffmpeg.deleteFile(outName);
      } catch {
        // Ignore virtual FS cleanup
      }
    }
  }
}
