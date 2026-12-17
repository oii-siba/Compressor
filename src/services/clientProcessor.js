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
  } else if (targetBytes >= file.size && !options.isConversion && (requested === 'original' || targetExt === file.name.split('.').pop()?.toLowerCase())) {
    // Target is already larger than or equal to the original file; apply standard optimization without inflating
    const quality = getEffectiveQuality(options);
    const candidate = await encodeCanvas(width, height, quality);
    blob = candidate.size <= file.size ? candidate : file;
    if (candidate.size > file.size) {
      notice = `Original file (${formatBytes(file.size)}) is already smaller than your ${formatBytes(targetBytes)} target; kept original.`;
    }
  } else if (isLossy) {
    // Binary search quality at full/requested dimensions first to preserve maximum visual quality
    let low = 0.04;
    let high = 0.96;
    let bestUnder = null;
    let smallestBlob = null;

    for (let iter = 0; iter < 9; iter++) {
      const mid = Number(((low + high) / 2).toFixed(3));
      const candidate = await encodeCanvas(width, height, mid);
      if (!smallestBlob || candidate.size < smallestBlob.size) smallestBlob = candidate;
      if (candidate.size <= targetBytes) {
        if (!bestUnder || candidate.size > bestUnder.size) bestUnder = candidate;
        low = mid + 0.015;
      } else {
        high = mid - 0.015;
      }
      if (low > high) break;
    }

    if (bestUnder) {
      blob = bestUnder;
    } else {
      // Progressive downscaling if quality alone cannot reach targetBytes
      const scaleFactors = [0.85, 0.72, 0.58, 0.45, 0.32, 0.22, 0.14];
      for (const factor of scaleFactors) {
        const sw = Math.max(48, Math.round(width * factor));
        const sh = Math.max(48, Math.round(height * factor));
        let sLow = 0.05;
        let sHigh = 0.88;
        let sBest = null;
        for (let iter = 0; iter < 6; iter++) {
          const mid = Number(((sLow + sHigh) / 2).toFixed(3));
          const candidate = await encodeCanvas(sw, sh, mid);
          if (!smallestBlob || candidate.size < smallestBlob.size) smallestBlob = candidate;
          if (candidate.size <= targetBytes) {
            if (!sBest || candidate.size > sBest.size) sBest = candidate;
            sLow = mid + 0.02;
          } else {
            sHigh = mid - 0.02;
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
        notice = `Target size (${formatBytes(targetBytes)}) could not be reached for ${targetExt.toUpperCase()}; closest valid output is ${formatBytes(blob.size)}.`;
      }
    }
  } else {
    // Lossless PNG ignores quality; downscale dimensions progressively to approach targetBytes
    blob = await encodeCanvas(width, height, undefined);
    if (blob.size > targetBytes) {
      const scaleFactors = [0.85, 0.7, 0.55, 0.42, 0.3, 0.2, 0.12];
      for (const factor of scaleFactors) {
        const sw = Math.max(48, Math.round(width * factor));
        const sh = Math.max(48, Math.round(height * factor));
        const candidate = await encodeCanvas(sw, sh, undefined);
        if (candidate.size < blob.size) blob = candidate;
        if (blob.size <= targetBytes) break;
      }
      if (blob.size > targetBytes) {
        notice = `PNG is lossless and reached ${formatBytes(blob.size)} (target ${formatBytes(targetBytes)}). Convert to WebP or JPEG for smaller target sizes.`;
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
    targetBytes: targetBytes || null,
    targetMet: targetBytes ? blob.size <= targetBytes : null,
    notice,
    ...stats,
  };
}

async function optimizeEmbeddedPdfJpegs(pdfDoc, { maxImageDim = 1600, jpegQuality = 0.7 } = {}) {
  const { PDFName, PDFRawStream, PDFNumber } = await import('pdf-lib');
  const entries = pdfDoc.context.enumerateIndirectObjects();
  let optimizedCount = 0;

  for (const [ref, obj] of entries) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    if (!dict || dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;

    const filter = dict.get(PDFName.of('Filter'));
    if (filter !== PDFName.of('DCTDecode')) continue;

    const rawBytes = obj.contents;
    if (!rawBytes || rawBytes.length < 4096) continue;

    try {
      const srcBlob = new Blob([rawBytes], { type: 'image/jpeg' });
      const img = await loadImageElement(srcBlob);
      const origW = img.naturalWidth || img.width;
      const origH = img.naturalHeight || img.height;
      if (!origW || !origH) continue;

      const hasMask = Boolean(dict.get(PDFName.of('SMask')) || dict.get(PDFName.of('Mask')));
      let targetW = origW;
      let targetH = origH;

      // Preserve exact pixel dimensions if an alpha/stencil mask is attached
      if (!hasMask && maxImageDim && Math.max(origW, origH) > maxImageDim) {
        const scale = maxImageDim / Math.max(origW, origH);
        targetW = Math.max(1, Math.round(origW * scale));
        targetH = Math.max(1, Math.round(origH * scale));
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const reencodedBlob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', jpegQuality)
      );
      canvas.width = 0;
      canvas.height = 0;

      if (!reencodedBlob || reencodedBlob.size >= rawBytes.length) continue;

      const newBytes = new Uint8Array(await reencodedBlob.arrayBuffer());
      const newDict = dict.clone(pdfDoc.context);
      newDict.set(PDFName.of('Width'), PDFNumber.of(targetW));
      newDict.set(PDFName.of('Height'), PDFNumber.of(targetH));
      newDict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
      newDict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
      newDict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
      newDict.set(PDFName.of('Length'), PDFNumber.of(newBytes.length));
      newDict.delete(PDFName.of('DecodeParms'));
      newDict.delete(PDFName.of('Decode'));

      pdfDoc.context.assign(ref, PDFRawStream.of(newDict, newBytes));
      optimizedCount += 1;
    } catch {
      // Skip unreadable embedded image stream and preserve original
    }
  }

  return optimizedCount;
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

  const level = options.compressionLevel || 'balanced';
  const targetBytes =
    options.targetBytes && Number(options.targetBytes) > 0 ? Number(options.targetBytes) : null;

  // Stage 1: In-place optimization of embedded JPEG streams (preserves selectable text, vectors & hyperlinks)
  const stage1MaxDim = targetBytes ? 1280 : level === 'high' ? 1200 : level === 'low' ? 2000 : 1600;
  const stage1Quality = targetBytes ? 0.58 : level === 'high' ? 0.55 : level === 'low' ? 0.82 : 0.7;
  await optimizeEmbeddedPdfJpegs(pdfDoc, {
    maxImageDim: stage1MaxDim,
    jpegQuality: stage1Quality,
  });

  const compressedBytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  let blob = new Blob([compressedBytes], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.pdf$/i, '');
  let notice = null;
  let pdfRasterNotice = null;

  // Stage 2: If targetBytes is set and Stage 1 is still larger (or high compression on a scanned/FlateDecode PDF),
  // perform adaptive page-image optimization via pdfjs-dist + pdf-lib.
  const shouldRunStage2 =
    (targetBytes && blob.size > targetBytes) ||
    (!targetBytes && level === 'high' && blob.size > file.size * 0.92 && file.size > 200 * 1024);

  if (shouldRunStage2) {
    let loadingTask = null;
    let srcPdf = null;
    try {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();

      loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes.slice(0)) });
      srcPdf = await loadingTask.promise;
      const attempts = targetBytes
        ? [
            { scale: 1.4, quality: 0.72 },
            { scale: 1.1, quality: 0.55 },
            { scale: 0.85, quality: 0.42 },
            { scale: 0.65, quality: 0.32 },
            { scale: 0.5, quality: 0.24 },
            { scale: 0.38, quality: 0.18 },
            { scale: 0.28, quality: 0.13 },
          ]
        : [{ scale: 1.35, quality: 0.7 }];

      let bestBlob = blob;
      for (const attempt of attempts) {
        const outDoc = await PDFDocument.create();
        for (let p = 1; p <= srcPdf.numPages; p++) {
          const page = await srcPdf.getPage(p);
          const baseViewport = page.getViewport({ scale: 1 });
          const maxDim = Math.max(baseViewport.width, baseViewport.height) || 1;
          const minScale = Math.min(1, 180 / maxDim);
          const effectiveScale = Math.max(minScale, attempt.scale);
          const viewport = page.getViewport({ scale: effectiveScale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(viewport.width));
          canvas.height = Math.max(1, Math.round(viewport.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;

          const jpgBlob = await new Promise((resolve) =>
            canvas.toBlob(resolve, 'image/jpeg', attempt.quality)
          );
          canvas.width = 0;
          canvas.height = 0;
          if (typeof page.cleanup === 'function') {
            page.cleanup();
          }
          if (!jpgBlob) continue;

          const jpgBytes = await jpgBlob.arrayBuffer();
          const embedded = await outDoc.embedJpg(jpgBytes);
          const outPage = outDoc.addPage([viewport.width, viewport.height]);
          outPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: viewport.width,
            height: viewport.height,
          });
        }

        const outBytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
        const candidateBlob = new Blob([outBytes], { type: 'application/pdf' });
        if (targetBytes) {
          if (candidateBlob.size < bestBlob.size) {
            bestBlob = candidateBlob;
          }
          if (bestBlob.size <= targetBytes) {
            break;
          }
        } else if (candidateBlob.size < bestBlob.size * 0.85) {
          bestBlob = candidateBlob;
        }
      }
      blob = bestBlob;
    } catch (pdfErr) {
      if (targetBytes) {
        pdfRasterNotice = `PDF stream optimization completed (${formatBytes(blob.size)}), but deep page re-encoding was unavailable (${pdfErr?.message || 'worker error'}).`;
      }
    } finally {
      if (srcPdf && typeof srcPdf.cleanup === 'function') {
        await srcPdf.cleanup().catch(() => {});
      }
      if (loadingTask && typeof loadingTask.destroy === 'function') {
        await loadingTask.destroy().catch(() => {});
      }
    }
  }

  // Never return a larger PDF than the original if it's already maximally optimized
  if (blob.size > file.size) {
    blob = new Blob([bytes], { type: 'application/pdf' });
  }

  const stats = computeStats(file.size, blob.size);

  if (pdfRasterNotice) {
    notice = pdfRasterNotice;
  } else if (targetBytes && blob.size > targetBytes) {
    notice = `Target Not Achieved: PDF optimized to ${formatBytes(blob.size)}, which is the closest valid output without unacceptable quality loss (requested ${formatBytes(targetBytes)}).`;
  } else if (!targetBytes && stats.percentage <= 1) {
    notice = 'This PDF is already well-optimized; searchable text and structure were preserved.';
  }

  return {
    originalName: file.name,
    processedName: `${baseName}-compressed.pdf`,
    outputFormat: 'PDF',
    mimeType: 'application/pdf',
    blob,
    downloadUrl: URL.createObjectURL(blob),
    targetBytes: targetBytes || null,
    targetMet: targetBytes ? blob.size <= targetBytes : null,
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
