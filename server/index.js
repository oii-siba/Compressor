import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { initDatabase } from './config/store.js';
import { cleanExpiredFiles, ensureStorageDirs } from './services/processor.js';
import authRoutes from './routes/auth.js';
import fileRoutes from './routes/files.js';
import historyRoutes from './routes/history.js';
import healthRoutes from './routes/health.js';
import membershipRoutes from './routes/membership.js';
import verificationRoutes from './routes/verification.js';
import cloudRoutes from './routes/cloud.js';
import quickdropRoutes, { cleanExpiredQuickDropSessions } from './routes/quickdrop.js';

const PORT = process.env.PORT || 5000;
const app = express();

app.use(cors());
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  })
);

ensureStorageDirs();

app.use('/api/auth', authRoutes);
app.use('/api', fileRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/membership', membershipRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/cloud', cloudRoutes);
app.use('/api/quickdrop', quickdropRoutes);

// Multer & general error handler
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File exceeds maximum upload size (25MB).' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: 'Maximum 10 files can be uploaded at once.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (
    err?.message?.startsWith('Blocked dangerous') ||
    err?.message?.startsWith('Unsupported file') ||
    err?.message?.startsWith('Invalid MIME')
  ) {
    return res.status(400).json({ error: err.message });
  }
  return res.status(500).json({ error: err?.message || 'Internal server error.' });
});

export const dbReady = initDatabase();

if (!process.env.VERCEL) {
  // Clean temporary files every 15 minutes (2-hour retention) and QuickDrop every 60s
  setInterval(() => cleanExpiredFiles(2 * 60 * 60 * 1000), 15 * 60 * 1000);
  setInterval(() => cleanExpiredQuickDropSessions(), 60 * 1000);

  dbReady.catch((err) => {
    console.warn('Database initialization warning:', err?.message || err);
  });

  app.listen(PORT, () => {
    console.log(`compressor API server running on http://localhost:${PORT}`);
  });
}

export default app;
