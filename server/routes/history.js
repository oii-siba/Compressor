import express from 'express';
import fs from 'fs';
import path from 'path';
import { requireAuth } from '../middleware/auth.js';
import { clearUserHistory, deleteHistoryEntry, getUserHistory } from '../config/store.js';
import { PROCESSED_DIR } from '../services/processor.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const entries = await getUserHistory(req.user.id);
    const enriched = entries.map((entry) => {
      const filePath = path.join(PROCESSED_DIR, path.basename(entry.storedFilename || ''));
      const available = Boolean(entry.storedFilename && fs.existsSync(filePath));
      return {
        ...entry,
        available,
        downloadUrl: available
          ? `/api/download/${encodeURIComponent(entry.storedFilename)}?name=${encodeURIComponent(
              entry.processedName
            )}`
          : null,
      };
    });

    res.json({ history: enriched });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load history.' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const removed = await deleteHistoryEntry(req.user.id, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'History item not found.' });
    }
    if (removed.storedFilename) {
      const filePath = path.join(PROCESSED_DIR, path.basename(removed.storedFilename));
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // Ignore file removal error
        }
      }
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to delete history item.' });
  }
});

router.delete('/', requireAuth, async (req, res) => {
  try {
    const count = await clearUserHistory(req.user.id);
    res.json({ deletedCount: count });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to clear history.' });
  }
});

export default router;
