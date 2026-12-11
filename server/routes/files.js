import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { optionalAuth } from '../middleware/auth.js';
import { addHistoryEntry, ensureEntitlementUser } from '../config/store.js';
import { getLimitsForPlan } from '../config/planLimits.js';
import { convertDocxToPdf } from '../services/docxConverter.js';
import { convertPdfToDocx } from '../services/pdfToDocxConverter.js';
import {
  UPLOADS_DIR,
  PROCESSED_DIR,
  ensureStorageDirs,
  compressSingleFile,
  createZipArchive,
  convertFiles,
} from '../services/processor.js';

const router = express.Router();
ensureStorageDirs();

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.js', '.mjs', '.cjs',
  '.php', '.py', '.rb', '.pl', '.dll', '.msi', '.scr', '.jar', '.com', '.pif',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.tiff',
  '.pdf', '.docx', '.doc', '.txt', '.csv', '.html', '.svg',
  '.wav', '.mp3', '.mp4', '.mov', '.avi', '.zip',
]);

const ALLOWED_MIME_PREFIXES = [
  'image/',
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/',
  'audio/',
  'video/',
];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureStorageDirs();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: {
    files: 10,
    fileSize: 25 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      return cb(new Error(`Blocked dangerous file type: ${ext}`));
    }
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error(`Unsupported file extension: ${ext || 'unknown'}`));
    }
    const mime = (file.mimetype || '').toLowerCase();
    const mimeAllowed =
      mime === 'application/octet-stream' ||
      ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));
    if (!mimeAllowed) {
      return cb(new Error(`Invalid MIME type (${mime}) for ${file.originalname}`));
    }
    cb(null, true);
  },
});

const docxUpload = multer({
  storage,
  limits: {
    files: 1,
    fileSize: 100 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.docx') {
      return cb(new Error('Only .docx Word documents are supported for DOCX to PDF conversion.'));
    }
    cb(null, true);
  },
});

const pdfToDocxUpload = multer({
  storage,
  limits: {
    files: 1,
    fileSize: 100 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.pdf') {
      return cb(new Error('Only .pdf files are supported for PDF to DOCX conversion.'));
    }
    cb(null, true);
  },
});

function rejectIfUnverifiedUser(req, res) {
  if (req.user && !req.user.emailVerified) {
    res.status(403).json({
      code: 'EMAIL_NOT_VERIFIED',
      error: 'Please verify your email address before processing files.',
    });
    return true;
  }
  return false;
}

function cleanupUploadedFiles(files = []) {
  for (const f of files) {
    if (f?.path && fs.existsSync(f.path)) {
      try {
        fs.unlinkSync(f.path);
      } catch {
        // Ignore cleanup error
      }
    }
  }
}

function parseSettings(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function formatResult(r) {
  const spaceSaved = Math.max(0, r.originalSize - r.finalSize);
  const compressionPercentage =
    r.originalSize > 0 ? Math.max(0, Math.round((spaceSaved / r.originalSize) * 100)) : 0;

  return {
    ...r,
    spaceSaved,
    compressionPercentage,
    downloadUrl: `/api/download/${encodeURIComponent(r.storedFilename)}?name=${encodeURIComponent(
      r.processedName
    )}`,
  };
}

router.post('/compress', optionalAuth, upload.array('files', 10), async (req, res) => {
  const files = req.files || [];
  try {
    if (rejectIfUnverifiedUser(req, res)) return;
    if (!files.length) {
      return res.status(400).json({ error: 'Please upload at least one file.' });
    }

    const settings = parseSettings(req.body?.settings);
    const maxBytes = (Number(settings.maxFileSizeMb) || 25) * 1024 * 1024;

    for (const file of files) {
      if (file.size > maxBytes) {
        cleanupUploadedFiles(files);
        return res.status(413).json({
          error: `${file.originalname} exceeds your ${settings.maxFileSizeMb || 25}MB limit.`,
        });
      }
    }

    let results = [];
    if (settings.bundleZip && files.length > 1) {
      const zipped = await createZipArchive(files);
      results = [zipped];
    } else {
      for (const file of files) {
        const processed = await compressSingleFile(file, settings);
        results.push(processed);
      }
    }

    const formatted = results.map(formatResult);

    if (req.user) {
      for (const item of formatted) {
        await addHistoryEntry({
          userId: req.user.id,
          operation: 'compress',
          originalName: item.originalName,
          processedName: item.processedName,
          storedFilename: item.storedFilename,
          originalSize: item.originalSize,
          finalSize: item.finalSize,
          outputFormat: item.outputFormat,
          compressionPercentage: item.compressionPercentage,
        });
      }
    }

    res.json({ files: formatted });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Compression failed.' });
  } finally {
    cleanupUploadedFiles(files);
  }
});

router.post('/convert', optionalAuth, upload.array('files', 10), async (req, res) => {
  const files = req.files || [];
  try {
    if (rejectIfUnverifiedUser(req, res)) return;
    if (!files.length) {
      return res.status(400).json({ error: 'Please upload at least one file.' });
    }

    const settings = parseSettings(req.body?.settings);
    const targetFormat = req.body?.targetFormat || settings.defaultOutputFormat || 'webp';
    const maxBytes = (Number(settings.maxFileSizeMb) || 25) * 1024 * 1024;

    for (const file of files) {
      if (file.size > maxBytes) {
        cleanupUploadedFiles(files);
        return res.status(413).json({
          error: `${file.originalname} exceeds your ${settings.maxFileSizeMb || 25}MB limit.`,
        });
      }
    }

    const results = await convertFiles(files, targetFormat, settings);
    const formatted = results.map(formatResult);

    if (req.user) {
      for (const item of formatted) {
        await addHistoryEntry({
          userId: req.user.id,
          operation: 'convert',
          originalName: item.originalName,
          processedName: item.processedName,
          storedFilename: item.storedFilename,
          originalSize: item.originalSize,
          finalSize: item.finalSize,
          outputFormat: item.outputFormat,
          compressionPercentage: item.compressionPercentage,
        });
      }
    }

    res.json({ files: formatted });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Conversion failed.' });
  } finally {
    cleanupUploadedFiles(files);
  }
});

router.post('/convert/docx-to-pdf', optionalAuth, docxUpload.single('file'), async (req, res) => {
  const file = req.file;
  try {
    if (rejectIfUnverifiedUser(req, res)) return;
    if (!file) {
      return res.status(400).json({ error: 'Please upload a .docx file to convert.' });
    }

    let isPro = false;
    if (req.user) {
      const entUser = await ensureEntitlementUser({
        uid: req.user.uid || req.user.id,
        email: req.user.email,
        name: req.user.name,
      });
      isPro = Boolean(entUser?.lifetime_access || entUser?.plan === 'PRO');
    }

    const limits = getLimitsForPlan(isPro);
    const maxBytes = limits.maxFileSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      return res.status(413).json({
        error: `${file.originalname} exceeds the ${limits.maxFileSizeMb} MB limit on your ${isPro ? 'Pro' : 'Free'} plan.`,
      });
    }

    const { pdfBuffer, engineUsed } = await convertDocxToPdf(file.path, file.originalname);
    const outName = `${path.basename(file.originalname, path.extname(file.originalname))}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${outName.replace(/"/g, '')}"`);
    res.setHeader('X-Conversion-Engine', engineUsed);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'DOCX to PDF conversion failed.' });
  } finally {
    if (file) cleanupUploadedFiles([file]);
  }
});

router.post('/convert/pdf-to-docx', optionalAuth, pdfToDocxUpload.single('file'), async (req, res) => {
  const file = req.file;
  try {
    if (rejectIfUnverifiedUser(req, res)) return;
    if (!file) {
      return res.status(400).json({ error: 'Please upload a .pdf file to convert.' });
    }

    let isPro = false;
    if (req.user) {
      const entUser = await ensureEntitlementUser({
        uid: req.user.uid || req.user.id,
        email: req.user.email,
        name: req.user.name,
      });
      isPro = Boolean(entUser?.lifetime_access || entUser?.plan === 'PRO');
    }

    const limits = getLimitsForPlan(isPro);
    const maxBytes = limits.maxFileSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      return res.status(413).json({
        error: `${file.originalname} exceeds the ${limits.maxFileSizeMb} MB limit on your ${isPro ? 'Pro' : 'Free'} plan.`,
      });
    }

    const { docxBuffer, pageCount, ocrPagesCount, engineUsed } = await convertPdfToDocx(
      file.path,
      file.originalname
    );
    const outName = `${path.basename(file.originalname, path.extname(file.originalname))}.docx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${outName.replace(/"/g, '')}"`);
    res.setHeader('X-Conversion-Engine', engineUsed);
    if (pageCount !== null) res.setHeader('X-Page-Count', String(pageCount));
    res.setHeader('X-Ocr-Pages', String(ocrPagesCount || 0));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(docxBuffer);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'PDF to DOCX conversion failed.' });
  } finally {
    if (file) cleanupUploadedFiles([file]);
  }
});

router.get('/download/:storedFilename', (req, res) => {
  const safeStored = path.basename(req.params.storedFilename);
  const fullPath = path.join(PROCESSED_DIR, safeStored);

  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Processed file has expired or was deleted.' });
  }

  const downloadName = req.query.name ? path.basename(String(req.query.name)) : safeStored;
  const autoDelete = req.query.autoDelete === 'true';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(fullPath, downloadName, (err) => {
    if (!err && autoDelete && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup error
      }
    }
  });
});

export default router;
