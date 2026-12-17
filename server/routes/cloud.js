import express from 'express';
import crypto from 'crypto';

const router = express.Router();

// Short-lived in-memory OAuth state & token sessions (never persisted to disk or frontend)
const pendingStates = new Map(); // state -> { provider, redirectUri, createdAt }
const cloudSessions = new Map(); // sessionId -> { provider, accessToken, accountLabel, expiresAt }

const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 55 * 60 * 1000;

function cleanupMaps() {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (now - v.createdAt > STATE_TTL_MS) pendingStates.delete(k);
  }
  for (const [k, v] of cloudSessions.entries()) {
    if (now > v.expiresAt) cloudSessions.delete(k);
  }
}

function getGoogleConfig(req) {
  const clientId = (process.env.GOOGLE_DRIVE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_DRIVE_CLIENT_SECRET || '').trim();
  const redirectUri = (
    process.env.GOOGLE_DRIVE_REDIRECT_URI ||
    (req ? `${getBaseUrl(req)}/api/cloud/google/callback` : '')
  ).trim();
  const missing = [
    !clientId && 'GOOGLE_DRIVE_CLIENT_ID',
    !clientSecret && 'GOOGLE_DRIVE_CLIENT_SECRET',
  ].filter(Boolean);
  return { clientId, clientSecret, redirectUri, missing, configured: missing.length === 0 };
}

function getDropboxConfig(req) {
  const appKey = (process.env.DROPBOX_APP_KEY || '').trim();
  const appSecret = (process.env.DROPBOX_APP_SECRET || '').trim();
  const redirectUri = (
    process.env.DROPBOX_REDIRECT_URI ||
    (req ? `${getBaseUrl(req)}/api/cloud/dropbox/callback` : '')
  ).trim();
  const missing = [
    !appKey && 'DROPBOX_APP_KEY',
    !appSecret && 'DROPBOX_APP_SECRET',
  ].filter(Boolean);
  return { appKey, appSecret, redirectUri, missing, configured: missing.length === 0 };
}

function getBaseUrl(req) {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = forwardedProto ? String(forwardedProto).split(',')[0].trim() : req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:5000';
  return `${proto}://${host}`;
}

function renderPopupCallbackHtml(payload) {
  const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Compressor Cloud Auth</title></head>
<body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#fffaf7;color:#1e293b;">
  <p style="font-size:14px;">Completing authentication...</p>
  <script>
    (function () {
      var data = ${serialized};
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(data, '*');
      }
      window.close();
    })();
  </script>
</body>
</html>`;
}

function getSessionFromReq(req, expectedProvider) {
  cleanupMaps();
  const sessionId = String(req.headers['x-cloud-session'] || '').trim();
  if (!sessionId) return null;
  const session = cloudSessions.get(sessionId);
  if (!session || session.provider !== expectedProvider || Date.now() > session.expiresAt) {
    if (session) cloudSessions.delete(sessionId);
    return null;
  }
  return session;
}

router.get('/status', (req, res) => {
  const google = getGoogleConfig(req);
  const dropbox = getDropboxConfig(req);
  res.json({
    googleDrive: google.configured,
    dropbox: dropbox.configured,
    redirectUris: {
      googleDrive: google.redirectUri,
      dropbox: dropbox.redirectUri,
    },
    missing: {
      googleDrive: google.missing,
      dropbox: dropbox.missing,
    },
  });
});

// ========================
// GOOGLE DRIVE OAUTH & API
// ========================

router.get('/google/auth-url', (req, res) => {
  cleanupMaps();
  const { clientId, redirectUri, missing, configured } = getGoogleConfig(req);
  if (!configured) {
    return res.status(503).json({
      error: `Google Drive OAuth is not configured on the server. Missing: ${missing.join(', ')}.`,
      code: 'PROVIDER_NOT_CONFIGURED',
      missing,
      redirectUri,
    });
  }

  const state = crypto.randomBytes(24).toString('hex');
  pendingStates.set(state, { provider: 'google', redirectUri, createdAt: Date.now() });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive.readonly',
    access_type: 'online',
    include_granted_scopes: 'true',
    prompt: 'consent select_account',
    state,
  });

  res.json({ authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

router.get('/google/callback', async (req, res) => {
  cleanupMaps();
  const { code, state, error } = req.query;

  if (error) {
    return res.send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'google',
        error: error === 'access_denied' ? 'Google Drive sign-in was cancelled.' : String(error),
      })
    );
  }

  const pending = pendingStates.get(String(state || ''));
  pendingStates.delete(String(state || ''));
  if (!pending || pending.provider !== 'google' || !code) {
    return res.status(400).send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'google',
        error: 'Invalid or expired OAuth state. Please try connecting again.',
      })
    );
  }

  const { clientId, clientSecret, configured } = getGoogleConfig();
  if (!configured) {
    return res.status(503).send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'google',
        error: 'Google Drive OAuth credentials are not configured on the server.',
      })
    );
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: pending.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || 'Failed to exchange Google authorization code.');
    }

    const sessionId = crypto.randomBytes(24).toString('hex');
    const ttlMs = tokenData.expires_in ? Number(tokenData.expires_in) * 1000 : SESSION_TTL_MS;
    cloudSessions.set(sessionId, {
      provider: 'google',
      accessToken: tokenData.access_token,
      expiresAt: Date.now() + Math.min(ttlMs, SESSION_TTL_MS),
    });

    return res.send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'google',
        sessionId,
      })
    );
  } catch (err) {
    return res.status(500).send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'google',
        error: err?.message || 'Google Drive authentication failed.',
      })
    );
  }
});

router.get('/google/files', async (req, res) => {
  const session = getSessionFromReq(req, 'google');
  if (!session) {
    return res.status(401).json({ error: 'Google Drive session expired. Please reconnect.' });
  }

  const folderId = String(req.query.folderId || 'root').replace(/[^a-zA-Z0-9_-]/g, '');
  const search = String(req.query.q || '').trim().replace(/'/g, "\\'");

  const qParts = [`'${folderId || 'root'}' in parents`, 'trashed = false'];
  if (search) {
    qParts.push(`name contains '${search}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,size,modifiedTime)',
    orderBy: 'folder,name',
    pageSize: '60',
  });

  try {
    const driveRes = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    const data = await driveRes.json().catch(() => ({}));
    if (driveRes.status === 401) {
      return res.status(401).json({ error: 'Google Drive token expired. Please reconnect.' });
    }
    if (driveRes.status === 403) {
      return res.status(403).json({ error: 'Permission denied accessing Google Drive files.' });
    }
    if (!driveRes.ok) {
      return res.status(driveRes.status).json({
        error: data?.error?.message || 'Failed to list Google Drive files.',
      });
    }

    const items = (data.files || []).map((f) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      isFolder: f.mimeType === 'application/vnd.google-apps.folder',
      size: f.size ? Number(f.size) : null,
      modifiedTime: f.modifiedTime || null,
    }));

    return res.json({ files: items });
  } catch (err) {
    return res.status(502).json({ error: err?.message || 'Unable to reach Google Drive API.' });
  }
});

router.get('/google/download/:fileId', async (req, res) => {
  const session = getSessionFromReq(req, 'google');
  if (!session) {
    return res.status(401).json({ error: 'Google Drive session expired. Please reconnect.' });
  }

  const fileId = String(req.params.fileId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!fileId) {
    return res.status(400).json({ error: 'Invalid Google Drive file ID.' });
  }

  try {
    const metaRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,mimeType`,
      { headers: { Authorization: `Bearer ${session.accessToken}` } }
    );
    if (!metaRes.ok) {
      return res.status(metaRes.status).json({ error: 'Unable to read Google Drive file metadata.' });
    }
    const meta = await metaRes.json();

    let downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
    let outName = meta.name || 'drive-file';
    let outMime = meta.mimeType || 'application/octet-stream';

    if (outMime.startsWith('application/vnd.google-apps.')) {
      const exportMime = 'application/pdf';
      downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=${encodeURIComponent(exportMime)}`;
      outName = outName.endsWith('.pdf') ? outName : `${outName}.pdf`;
      outMime = exportMime;
    }

    const fileRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (!fileRes.ok) {
      return res.status(fileRes.status).json({ error: 'Failed to download file from Google Drive.' });
    }

    const buf = Buffer.from(await fileRes.arrayBuffer());
    res.setHeader('Content-Type', outMime);
    res.setHeader('X-File-Name', encodeURIComponent(outName));
    return res.send(buf);
  } catch (err) {
    return res.status(502).json({ error: err?.message || 'Google Drive download failed.' });
  }
});

// ========================
// DROPBOX OAUTH & API
// ========================

router.get('/dropbox/auth-url', (req, res) => {
  cleanupMaps();
  const { appKey, redirectUri, missing, configured } = getDropboxConfig(req);
  if (!configured) {
    return res.status(503).json({
      error: `Dropbox OAuth is not configured on the server. Missing: ${missing.join(', ')}.`,
      code: 'PROVIDER_NOT_CONFIGURED',
      missing,
      redirectUri,
    });
  }

  const state = crypto.randomBytes(24).toString('hex');
  pendingStates.set(state, { provider: 'dropbox', redirectUri, createdAt: Date.now() });

  const params = new URLSearchParams({
    client_id: appKey,
    redirect_uri: redirectUri,
    response_type: 'code',
    token_access_type: 'online',
    scope: 'files.metadata.read files.content.read',
    state,
  });

  res.json({ authUrl: `https://www.dropbox.com/oauth2/authorize?${params.toString()}` });
});

router.get('/dropbox/callback', async (req, res) => {
  cleanupMaps();
  const { code, state, error, error_description: errDesc } = req.query;

  if (error) {
    return res.send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'dropbox',
        error:
          error === 'access_denied'
            ? 'Dropbox sign-in was cancelled.'
            : String(errDesc || error),
      })
    );
  }

  const pending = pendingStates.get(String(state || ''));
  pendingStates.delete(String(state || ''));
  if (!pending || pending.provider !== 'dropbox' || !code) {
    return res.status(400).send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'dropbox',
        error: 'Invalid or expired Dropbox OAuth state. Please try again.',
      })
    );
  }

  const { appKey, appSecret, configured } = getDropboxConfig();
  if (!configured) {
    return res.status(503).send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'dropbox',
        error: 'Dropbox OAuth credentials are not configured on the server.',
      })
    );
  }

  try {
    const tokenRes = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        grant_type: 'authorization_code',
        client_id: appKey,
        client_secret: appSecret,
        redirect_uri: pending.redirectUri,
      }),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || 'Failed to exchange Dropbox authorization code.');
    }

    const sessionId = crypto.randomBytes(24).toString('hex');
    const ttlMs = tokenData.expires_in ? Number(tokenData.expires_in) * 1000 : SESSION_TTL_MS;
    cloudSessions.set(sessionId, {
      provider: 'dropbox',
      accessToken: tokenData.access_token,
      expiresAt: Date.now() + Math.min(ttlMs, SESSION_TTL_MS),
    });

    return res.send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'dropbox',
        sessionId,
      })
    );
  } catch (err) {
    return res.status(500).send(
      renderPopupCallbackHtml({
        type: 'COMPRESSOR_CLOUD_AUTH',
        provider: 'dropbox',
        error: err?.message || 'Dropbox authentication failed.',
      })
    );
  }
});

router.get('/dropbox/files', async (req, res) => {
  const session = getSessionFromReq(req, 'dropbox');
  if (!session) {
    return res.status(401).json({ error: 'Dropbox session expired. Please reconnect.' });
  }

  const folderPath = String(req.query.path || '');

  try {
    const dbxRes = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ path: folderPath, limit: 100 }),
    });
    const data = await dbxRes.json().catch(() => ({}));
    if (dbxRes.status === 401) {
      return res.status(401).json({ error: 'Dropbox token expired. Please reconnect.' });
    }
    if (!dbxRes.ok) {
      return res.status(dbxRes.status).json({
        error: data?.error_summary || 'Failed to list Dropbox files.',
      });
    }

    const items = (data.entries || [])
      .map((entry) => ({
        id: entry.id || entry.path_lower,
        name: entry.name,
        path: entry.path_display || entry.path_lower,
        isFolder: entry['.tag'] === 'folder',
        size: entry.size != null ? Number(entry.size) : null,
        modifiedTime: entry.client_modified || entry.server_modified || null,
      }))
      .sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    return res.json({ files: items });
  } catch (err) {
    return res.status(502).json({ error: err?.message || 'Unable to reach Dropbox API.' });
  }
});

router.post('/dropbox/download', async (req, res) => {
  const session = getSessionFromReq(req, 'dropbox');
  if (!session) {
    return res.status(401).json({ error: 'Dropbox session expired. Please reconnect.' });
  }

  const filePath = String(req.body?.path || '').trim();
  if (!filePath) {
    return res.status(400).json({ error: 'Dropbox file path is required.' });
  }

  try {
    const fileRes = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        'Dropbox-API-Arg': JSON.stringify({ path: filePath }),
      },
    });
    if (!fileRes.ok) {
      return res.status(fileRes.status).json({ error: 'Failed to download file from Dropbox.' });
    }

    const buf = Buffer.from(await fileRes.arrayBuffer());
    const fileName = filePath.split('/').pop() || 'dropbox-file';
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-File-Name', encodeURIComponent(fileName));
    return res.send(buf);
  } catch (err) {
    return res.status(502).json({ error: err?.message || 'Dropbox download failed.' });
  }
});

export default router;
