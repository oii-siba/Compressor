import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'compressor-uploads')
  : path.join(__dirname, '..', 'uploads');
export const PROCESSED_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'compressor-processed')
  : path.join(__dirname, '..', 'processed');

export function ensureStorageDirs() {
  [UPLOADS_DIR, PROCESSED_DIR].forEach((dir) => {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    } catch {
      // Ignore read-only filesystem errors in constrained environments
    }
  });
}

export function cleanExpiredFiles(maxAgeMs = 2 * 60 * 60 * 1000) {
  ensureStorageDirs();
  const now = Date.now();
  [UPLOADS_DIR, PROCESSED_DIR].forEach((dir) => {
    for (const file of fs.readdirSync(dir)) {
      const fullPath = path.join(dir, file);
      try {
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs > maxAgeMs) {
          fs.unlinkSync(fullPath);
        }
      } catch {
        // Ignore cleanup race errors
      }
    }
  });
}

function getEffectiveQuality(settings = {}) {
  const base = Number(settings.quality) || 75;
  const level = settings.compressionLevel || 'balanced';
  if (level === 'high') return Math.max(20, Math.min(95, base - 15));
  if (level === 'low') return Math.max(20, Math.min(95, base + 10));
  return Math.max(20, Math.min(95, base));
}

function makeStoredName(ext) {
  return `comp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
}

export async function compressSingleFile(file, settings = {}) {
  ensureStorageDirs();
  const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
  const baseName = path.basename(file.originalname, path.extname(file.originalname));
  const quality = getEffectiveQuality(settings);
  const preserveMetadata = Boolean(settings.preserveMetadata);
  const maxWidth = settings.maxWidth ? Number(settings.maxWidth) : null;
  const requestedFormat = (settings.outputFormat || 'original').toLowerCase();

  // Image compression with Sharp
  if (['jpg', 'jpeg', 'png', 'webp', 'avif'].includes(ext)) {
    let pipeline = sharp(file.path, { failOn: 'none' });
    if (preserveMetadata) {
      pipeline = pipeline.withMetadata();
    }
    if (maxWidth && maxWidth > 0) {
      pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
    }

    let targetExt = ext === 'jpeg' ? 'jpg' : ext;
    if (requestedFormat !== 'original' && ['jpg', 'jpeg', 'png', 'webp'].includes(requestedFormat)) {
      targetExt = requestedFormat === 'jpeg' ? 'jpg' : requestedFormat;
    }

    if (targetExt === 'jpg') {
      pipeline = pipeline.jpeg({ quality, mozjpeg: true });
    } else if (targetExt === 'png') {
      pipeline = pipeline.png({
        compressionLevel: 9,
        palette: true,
        quality,
      });
    } else if (targetExt === 'webp') {
      pipeline = pipeline.webp({ quality });
    } else if (targetExt === 'avif') {
      pipeline = pipeline.avif({ quality });
    }

    const storedFilename = makeStoredName(targetExt);
    const outPath = path.join(PROCESSED_DIR, storedFilename);
    await pipeline.toFile(outPath);

    const outStat = fs.statSync(outPath);
    // If image grew in size and user kept original format, keep original file bytes
    if (outStat.size >= file.size && requestedFormat === 'original' && !maxWidth) {
      fs.copyFileSync(file.path, outPath);
    }

    const finalSize = fs.statSync(outPath).size;
    return {
      originalName: file.originalname,
      processedName: `${baseName}-compressed.${targetExt}`,
      storedFilename,
      originalSize: file.size,
      finalSize,
      outputFormat: targetExt.toUpperCase(),
    };
  }

  // PDF compression with pdf-lib
  if (ext === 'pdf') {
    const pdfBytes = fs.readFileSync(file.path);
    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    if (!preserveMetadata) {
      pdfDoc.setTitle('');
      pdfDoc.setAuthor('');
      pdfDoc.setSubject('');
      pdfDoc.setKeywords([]);
      pdfDoc.setProducer('compressor');
      pdfDoc.setCreator('compressor');
    }
    const compressedBytes = await pdfDoc.save({ useObjectStreams: true });
    const storedFilename = makeStoredName('pdf');
    const outPath = path.join(PROCESSED_DIR, storedFilename);

    // Keep whichever is smaller
    if (compressedBytes.length < pdfBytes.length) {
      fs.writeFileSync(outPath, compressedBytes);
    } else {
      fs.writeFileSync(outPath, pdfBytes);
    }

    const finalSize = fs.statSync(outPath).size;
    return {
      originalName: file.originalname,
      processedName: `${baseName}-compressed.pdf`,
      storedFilename,
      originalSize: file.size,
      finalSize,
      outputFormat: 'PDF',
    };
  }

  // Video compression requires FFmpeg
  if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
    throw new Error(
      `Video compression for .${ext} requires FFmpeg, which is not configured on this server.`
    );
  }

  // All other files -> ZIP archive via JSZip
  const zip = new JSZip();
  zip.file(file.originalname, fs.readFileSync(file.path));
  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  const storedFilename = makeStoredName('zip');
  const outPath = path.join(PROCESSED_DIR, storedFilename);
  fs.writeFileSync(outPath, zipBuffer);

  return {
    originalName: file.originalname,
    processedName: `${baseName}.zip`,
    storedFilename,
    originalSize: file.size,
    finalSize: zipBuffer.length,
    outputFormat: 'ZIP',
  };
}

export async function createZipArchive(files) {
  ensureStorageDirs();
  const zip = new JSZip();
  let totalOriginal = 0;

  for (const file of files) {
    totalOriginal += file.size;
    zip.file(file.originalname, fs.readFileSync(file.path));
  }

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  const storedFilename = makeStoredName('zip');
  const outPath = path.join(PROCESSED_DIR, storedFilename);
  fs.writeFileSync(outPath, zipBuffer);

  return {
    originalName: files.length === 1 ? files[0].originalname : `${files.length} files`,
    processedName: files.length === 1 ? `${path.parse(files[0].originalname).name}.zip` : 'compressed-archive.zip',
    storedFilename,
    originalSize: totalOriginal,
    finalSize: zipBuffer.length,
    outputFormat: 'ZIP',
  };
}

export async function convertFiles(files, targetFormat, settings = {}) {
  ensureStorageDirs();
  const format = (targetFormat || 'webp').toLowerCase();
  const quality = getEffectiveQuality(settings);

  // Images to PDF (merges all uploaded images into one PDF)
  if (format === 'pdf') {
    const pdfDoc = await PDFDocument.create();
    let totalOriginal = 0;

    for (const file of files) {
      totalOriginal += file.size;
      const ext = path.extname(file.originalname).toLowerCase();
      if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
        throw new Error(`Cannot convert ${file.originalname} to PDF. Only JPG, PNG, and WebP images are supported.`);
      }

      // Normalize all image formats cleanly to PNG via Sharp so pdf-lib embeds reliably
      const imgBuffer = await sharp(file.path, { failOn: 'none' }).png().toBuffer();
      const embedded = await pdfDoc.embedPng(imgBuffer);
      const page = pdfDoc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: embedded.width,
        height: embedded.height,
      });
    }

    const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
    const storedFilename = makeStoredName('pdf');
    const outPath = path.join(PROCESSED_DIR, storedFilename);
    fs.writeFileSync(outPath, pdfBytes);

    const baseName = files.length === 1 ? path.parse(files[0].originalname).name : 'converted-images';
    return [
      {
        originalName: files.length === 1 ? files[0].originalname : `${files.length} images`,
        processedName: `${baseName}.pdf`,
        storedFilename,
        originalSize: totalOriginal,
        finalSize: pdfBytes.length,
        outputFormat: 'PDF',
      },
    ];
  }

  if (format === 'zip') {
    const archive = await createZipArchive(files);
    return [archive];
  }

  if (format === 'pdf-to-images') {
    throw new Error(
      'Server-side PDF rasterization requires Poppler/Ghostscript which is not installed in this environment.'
    );
  }

  // Image-to-Image conversion (png, jpg, webp)
  const validTargets = ['png', 'jpg', 'jpeg', 'webp'];
  if (!validTargets.includes(format)) {
    throw new Error(`Unsupported target format: ${targetFormat}`);
  }

  const normalizedExt = format === 'jpeg' ? 'jpg' : format;
  const results = [];

  for (const file of files) {
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    if (!['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'tiff'].includes(ext)) {
      throw new Error(`Cannot convert ${file.originalname} to ${normalizedExt.toUpperCase()}.`);
    }

    let pipeline = sharp(file.path, { failOn: 'none' });
    if (settings.preserveMetadata) {
      pipeline = pipeline.withMetadata();
    }

    if (normalizedExt === 'jpg') {
      pipeline = pipeline.flatten({ background: '#ffffff' }).jpeg({ quality, mozjpeg: true });
    } else if (normalizedExt === 'png') {
      pipeline = pipeline.png({ compressionLevel: 9 });
    } else if (normalizedExt === 'webp') {
      pipeline = pipeline.webp({ quality });
    }

    const storedFilename = makeStoredName(normalizedExt);
    const outPath = path.join(PROCESSED_DIR, storedFilename);
    await pipeline.toFile(outPath);

    const finalSize = fs.statSync(outPath).size;
    const baseName = path.parse(file.originalname).name;
    results.push({
      originalName: file.originalname,
      processedName: `${baseName}.${normalizedExt}`,
      storedFilename,
      originalSize: file.size,
      finalSize,
      outputFormat: normalizedExt.toUpperCase(),
    });
  }

  return results;
}
