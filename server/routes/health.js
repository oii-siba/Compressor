import express from 'express';
import fs from 'fs';
import { execSync } from 'child_process';
import sharp from 'sharp';
import { getDbStatus } from '../config/store.js';
import { UPLOADS_DIR, PROCESSED_DIR, ensureStorageDirs } from '../services/processor.js';
import { detectDocxEngine } from '../services/docxConverter.js';
import { detectPdfToDocxEngine } from '../services/pdfToDocxConverter.js';

const router = express.Router();

let cachedFfmpeg = null;
let lastFfmpegCheck = 0;

function hasFfmpeg() {
  const now = Date.now();
  if (cachedFfmpeg !== null && now - lastFfmpegCheck < 60_000) {
    return cachedFfmpeg;
  }
  try {
    execSync('ffmpeg -version', { stdio: 'ignore' });
    cachedFfmpeg = true;
  } catch {
    cachedFfmpeg = false;
  }
  lastFfmpegCheck = now;
  return cachedFfmpeg;
}

router.get('/', async (_req, res) => {
  const checkedAt = new Date().toISOString();

  let uploadWritable = false;
  try {
    ensureStorageDirs();
    fs.accessSync(UPLOADS_DIR, fs.constants.W_OK);
    fs.accessSync(PROCESSED_DIR, fs.constants.W_OK);
    uploadWritable = true;
  } catch {
    uploadWritable = false;
  }

  let sharpOperational = false;
  try {
    sharp({
      create: { width: 2, height: 2, channels: 3, background: { r: 255, g: 255, b: 255 } },
    });
    sharpOperational = true;
  } catch {
    sharpOperational = false;
  }

  let dbStatus = { mode: 'local-json', connected: false };
  try {
    dbStatus = getDbStatus();
  } catch {
    dbStatus = { mode: 'local-json', connected: false };
  }

  const ffmpegAvailable = hasFfmpeg();

  let docxEngine = { ready: false, engine: 'unavailable' };
  try {
    docxEngine = await detectDocxEngine();
  } catch {
    docxEngine = { ready: false, engine: 'unavailable' };
  }

  let pdfToDocxEngine = { ready: false, engine: 'unavailable' };
  try {
    pdfToDocxEngine = await detectPdfToDocxEngine();
  } catch {
    pdfToDocxEngine = { ready: false, engine: 'unavailable' };
  }

  const services = [
    {
      id: 'website',
      name: 'Website & Frontend',
      status: 'Operational',
      detail: 'Web application and routing active.',
    },
    {
      id: 'api',
      name: 'API Server',
      status: 'Operational',
      detail: `Express API responding normally (Storage: ${dbStatus.mode}).`,
    },
    {
      id: 'upload',
      name: 'Upload Service',
      status: uploadWritable ? 'Operational' : 'Service Unavailable',
      detail: uploadWritable
        ? 'Temporary upload & processed storage directories are writable.'
        : 'Upload storage directory is not writable.',
    },
    {
      id: 'compression',
      name: 'File Compression Service',
      status: sharpOperational ? 'Operational' : 'Degraded Performance',
      detail: sharpOperational
        ? 'Image (Sharp), PDF (pdf-lib), ZIP (JSZip), and in-browser Video (FFmpeg.wasm) operational.'
        : 'Image processing engine unavailable.',
    },
    {
      id: 'conversion',
      name: 'File Conversion Service',
      status: sharpOperational ? 'Operational' : 'Service Unavailable',
      detail: sharpOperational
        ? 'JPG, PNG, WebP, and Images-to-PDF conversion operational.'
        : 'Conversion engine unavailable.',
    },
  ];

  const allOperational = services.every((s) => s.status === 'Operational');

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    status: allOperational ? 'healthy' : 'degraded',
    service: 'Compressor Backend',
    uptime: Math.floor(process.uptime()),
    timestamp: checkedAt,
    checks: {
      api: 'operational',
      database: dbStatus.connected ? 'connected' : 'local-fallback',
    },
    checkedAt,
    overall: allOperational ? 'Operational' : 'Degraded Performance',
    services,
    integrations: {
      googleDrive: Boolean(process.env.GOOGLE_DRIVE_CLIENT_ID),
      dropbox: Boolean(process.env.DROPBOX_APP_KEY),
      ffmpeg: ffmpegAvailable,
      mongodb: dbStatus.connected,
      docxToPdf: docxEngine.ready,
      docxEngine: docxEngine.engine,
      pdfToDocx: pdfToDocxEngine.ready,
      pdfToDocxEngine: pdfToDocxEngine.engine,
    },
  });
});

export default router;
