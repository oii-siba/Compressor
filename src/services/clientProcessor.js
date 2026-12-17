export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function computeStats(originalSize, finalSize) {
  const spaceSaved = originalSize - finalSize;
  const percentage =
    originalSize > 0 ? Math.round(((originalSize - finalSize) / originalSize) * 100) : 0;
  return {
    originalSize,
    finalSize,
    spaceSaved,
    percentage,
    isLarger: finalSize > originalSize,
  };
}

let avifEncodeSupported = null;
export async function supportsAvifEncoding() {
  if (avifEncodeSupported !== null) return avifEncodeSupported;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/avif', 0.8));
    avifEncodeSupported = Boolean(blob && blob.type === 'image/avif');
  } catch {
    avifEncodeSupported = false;
  }
  return avifEncodeSupported;
}

function getEffectiveQuality(settings = {}) {
  const base = Number(settings.quality) || 75;
  const level = settings.compressionLevel || 'balanced';
  if (level === 'high') return Math.max(0.2, Math.min(0.95, (base - 18) / 100));
  if (level === 'low') return Math.max(0.2, Math.min(0.95, (base + 12) / 100));
  return Math.max(0.2, Math.min(0.95, base / 100));
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not decode image: ${file.name}. It may be corrupted.`));
    };
    img.src = url;
  });
}

export async function processImageClient(file, options = {}) {
  if (file.size === 0) {
    throw new Error(`${file.name} is empty (0 bytes).`);
  }

  const img = await loadImageElement(file);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  const maxWidth = options.maxWidth ? Number(options.maxWidth) : null;
  if (maxWidth && maxWidth > 0 && width > maxWidth) {
    const ratio = maxWidth / width;
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const requested = (options.targetFormat || options.outputFormat || 'original').toLowerCase();
  const origExt = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'png';

  let targetExt = origExt === 'jpeg' ? 'jpg' : origExt;
  if (requested !== 'original') {
    targetExt = requested === 'jpeg' ? 'jpg' : requested;
  }

  let mimeType = 'image/png';
  if (targetExt === 'jpg') mimeType = 'image/jpeg';
  else if (targetExt === 'webp') mimeType = 'image/webp';
  else if (targetExt === 'avif') {
    const ok = await supportsAvifEncoding();
    if (!ok) {
      throw new Error('Your browser does not support AVIF encoding. Try WebP or PNG instead.');
    }
    mimeType = 'image/avif';
  }

  const targetBytes = options.targetBytes && Number(options.targetBytes) > 0 ? Number(options.targetBytes) : null;
  const isLossy = mimeType === 'image/jpeg' || mimeType === 'image/webp' || mimeType === 'image/avif';

  const encodeCanvas = (w, h, q) =>
    new Promise((resolve, reject) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cctx = c.getContext('2d');
      if (mimeType === 'image/jpeg') {
        cctx.fillStyle = '#ffffff';
        cctx.fillRect(0, 0, w, h);
      }
      cctx.drawImage(img, 0, 0, w, h);
      c.toBlob(
        (b) => {
          c.width = 0;
          c.height = 0;
          if (!b) reject(new Error(`Failed to encode ${file.name} as ${targetExt.toUpperCase()}.`));
          else resolve(b);
        },
        mimeType,
        q
      );
    });

  // Free initial scratch canvas
  canvas.width = 0;
  canvas.height = 0;

  let blob;
  let notice = null;

  if (!targetBytes) {
    const quality = getEffectiveQuality(options);
    blob = await encodeCanvas(width, height, quality);
  } else if (isLossy) {
    // Binary search quality at full/requested dimensions first to preserve maximum visual quality
    let low = 0.08;
    let high = 0.96;
    let bestUnder = null;
    let smallestBlob = null;

    for (let iter = 0; iter < 7; iter++) {
      const mid = Number(((low + high) / 2).toFixed(3));
      const candidate = await encodeCanvas(width, height, mid);
      if (!smallestBlob || candidate.size < smallestBlob.size) smallestBlob = candidate;
      if (candidate.size <= targetBytes) {
        bestUnder = candidate;
        low = mid + 0.02;
      } else {
        high = mid - 0.02;
      }
      if (low > high) break;
    }

    if (bestUnder) {
      blob = bestUnder;
    } else {
      // Progressive downscaling if quality alone cannot reach targetBytes
      const scaleFactors = [0.8, 0.65, 0.5, 0.35];
      for (const factor of scaleFactors) {
        const sw = Math.max(64, Math.round(width * factor));
        const sh = Math.max(64, Math.round(height * factor));
        let sLow = 0.1;
        let sHigh = 0.85;
        let sBest = null;
        for (let iter = 0; iter < 5; iter++) {
          const mid = Number(((sLow + sHigh) / 2).toFixed(3));
          const candidate = await encodeCanvas(sw, sh, mid);
          if (!smallestBlob || candidate.size < smallestBlob.size) smallestBlob = candidate;
          if (candidate.size <= targetBytes) {
            sBest = candidate;
            sLow = mid + 0.03;
          } else {
            sHigh = mid - 0.03;
          }
          if (sLow > sHigh) break;
        }
        if (sBest) {
          bestUnder = sBest;
          break;
        }
      }
      blob = bestUnder || smallestBlob;
      if (blob.size > targetBytes) {
        notice = `Target size (${formatBytes(targetBytes)}) is smaller than ${targetExt.toUpperCase()} can reasonably achieve here; produced ${formatBytes(blob.size)}.`;
      }
    }
  } else {
    // Lossless PNG ignores quality; downscale dimensions progressively to approach targetBytes
    blob = await encodeCanvas(width, height, undefined);
    if (blob.size > targetBytes) {
      const scaleFactors = [0.8, 0.65, 0.5, 0.35];
      for (const factor of scaleFactors) {
        const sw = Math.max(64, Math.round(width * factor));
        const sh = Math.max(64, Math.round(height * factor));
        const candidate = await encodeCanvas(sw, sh, undefined);
        if (candidate.size < blob.size) blob = candidate;
        if (blob.size <= targetBytes) break;
      }
      if (blob.size > targetBytes) {
        notice = `PNG is lossless and reached ${formatBytes(blob.size)} (target ${formatBytes(targetBytes)}). Switch Output Format to WebP or JPEG for smaller target sizes.`;
      }
    }
  }

  if (requested !== 'original' && blob.type !== mimeType) {
    throw new Error(`Browser could not encode ${targetExt.toUpperCase()} (got ${blob.type}).`);
  }

  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const suffix = options.isConversion ? '' : '-compressed';
  const processedName = `${baseName}${suffix}.${targetExt}`;
  const stats = computeStats(file.size, blob.size);

  return {
    originalName: file.name,
    processedName,
    outputFormat: targetExt.toUpperCase(),
    mimeType: blob.type,
    blob,
    downloadUrl: URL.createObjectURL(blob),
    notice,
    ...stats,
  };
}

export async function compressPdfClient(file, options = {}) {
  if (file.size === 0) {
    throw new Error(`${file.name} is empty (0 bytes).`);
  }

  const { PDFDocument } = await import('pdf-lib');
  const bytes = await file.arrayBuffer();

  let pdfDoc;
  try {
    pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch {
    throw new Error(`${file.name} is encrypted or corrupted and cannot be optimized.`);
  }

  if (!options.preserveMetadata) {
    pdfDoc.setTitle('');
    pdfDoc.setAuthor('');
    pdfDoc.setSubject('');
    pdfDoc.setKeywords([]);
    pdfDoc.setProducer('Compressor');
    pdfDoc.setCreator('Compressor');
  }

  const compressedBytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  const blob = new Blob([compressedBytes], { type: 'application/pdf' });
  const stats = computeStats(file.size, blob.size);
  const baseName = file.name.replace(/\.pdf$/i, '');

  const targetBytes =
    options.targetBytes && Number(options.targetBytes) > 0 ? Number(options.targetBytes) : null;

  let notice =
    stats.percentage <= 1
      ? 'This PDF is already well-optimized; searchable text and structure were preserved.'
      : null;

  if (targetBytes && blob.size > targetBytes) {
    notice = `PDF streams optimized to ${formatBytes(blob.size)}. Client-side PDF optimization preserves embedded media and cannot always hit ${formatBytes(targetBytes)}.`;
  }

  return {
    originalName: file.name,
    processedName: `${baseName}-compressed.pdf`,
    outputFormat: 'PDF',
    mimeType: 'application/pdf',
    blob,
    downloadUrl: URL.createObjectURL(blob),
    notice,
    ...stats,
  };
}

export async function imagesToPdfClient(files, options = {}) {
  if (!files.length) throw new Error('Select at least one image.');

  const { PDFDocument, PageSizes } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();

  const paperSize = options.paperSize || 'fit'; // 'fit' | 'a4' | 'letter'
  const orientation = options.orientation || 'portrait'; // 'portrait' | 'landscape'
  const marginMap = { none: 0, small: 20, medium: 40 };
  const margin = marginMap[options.margin || 'small'] ?? 20;

  let totalOriginal = 0;

  for (const file of files) {
    if (file.size === 0) throw new Error(`${file.name} is empty.`);
    totalOriginal += file.size;

    const img = await loadImageElement(file);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    // Normalize any image (JPG, PNG, WebP, AVIF) to clean PNG bytes for pdf-lib
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const pngBlob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    canvas.width = 0;
    canvas.height = 0;

    const pngBytes = await pngBlob.arrayBuffer();
    const embedded = await pdfDoc.embedPng(pngBytes);

    let pageW;
    let pageH;
    if (paperSize === 'a4') {
      [pageW, pageH] = orientation === 'landscape' ? [PageSizes.A4[1], PageSizes.A4[0]] : PageSizes.A4;
    } else if (paperSize === 'letter') {
      [pageW, pageH] =
        orientation === 'landscape' ? [PageSizes.Letter[1], PageSizes.Letter[0]] : PageSizes.Letter;
    } else {
      pageW = w + margin * 2;
      pageH = h + margin * 2;
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2);
    const scale = Math.min(availW / w, availH / h);
    const drawW = w * scale;
    const drawH = h * scale;

    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const baseName = files.length === 1 ? files[0].name.replace(/\.[^/.]+$/, '') : 'merged-images';
  const stats = computeStats(totalOriginal, blob.size);

  return {
    originalName: files.length === 1 ? files[0].name : `${files.length} images`,
    processedName: `${baseName}.pdf`,
    outputFormat: 'PDF',
    mimeType: 'application/pdf',
    blob,
    downloadUrl: URL.createObjectURL(blob),
    ...stats,
  };
}

export async function createZipClient(entries, archiveName = 'compressor-archive.zip', onProgress) {
  if (!entries || !entries.length) {
    throw new Error('Select at least one non-empty file to create a ZIP archive.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  let totalOriginal = 0;

  for (const entry of entries) {
    const file = entry.file || entry;
    const pathInZip = entry.relativePath || file.webkitRelativePath || file.name;
    totalOriginal += file.size || 0;
    zip.file(pathInZip, file);
  }

  const blob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (meta) => {
      if (onProgress) onProgress(Math.round(meta.percent));
    }
  );

  if (!blob || blob.size === 0) {
    throw new Error('Generated ZIP archive is empty.');
  }

  const safeZipName = archiveName.trim().endsWith('.zip')
    ? archiveName.trim()
    : `${archiveName.trim() || 'archive'}.zip`;
  const stats = computeStats(totalOriginal, blob.size);

  return {
    originalName: `${entries.length} file(s)`,
    processedName: safeZipName,
    outputFormat: 'ZIP',
    mimeType: 'application/zip',
    blob,
    downloadUrl: URL.createObjectURL(blob),
    ...stats,
  };
}

export async function bundleBlobsAsZip(results, zipName = 'compressed-files.zip') {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const r of results) {
    if (r?.blob) {
      zip.file(r.processedName, r.blob);
    }
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return {
    blob,
    name: zipName,
    downloadUrl: URL.createObjectURL(blob),
  };
}

export async function renderPdfFirstPageThumb(file) {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 0.4 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return { thumbUrl: url, pageCount: pdf.numPages };
}
