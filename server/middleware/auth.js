import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'compressor-local-dev-jwt-secret-key';
const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'compressor-f9d68';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = null;
let certsExpiresAt = 0;

async function getFirebasePublicCerts() {
  if (cachedCerts && Date.now() < certsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error('Unable to fetch Firebase public certificates.');
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  cachedCerts = await res.json();
  certsExpiresAt = Date.now() + ttlMs;
  return cachedCerts;
}

async function verifyToken(token) {
  const decodedHeader = jwt.decode(token, { complete: true });
  const kid = decodedHeader?.header?.kid;

  // Verify Firebase ID Token using Google's official public X.509 certificates
  if (kid) {
    const certs = await getFirebasePublicCerts();
    const cert = certs[kid];
    if (cert) {
      const payload = jwt.verify(token, cert, {
        algorithms: ['RS256'],
        audience: FIREBASE_PROJECT_ID,
        issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      });
      return {
        id: payload.user_id || payload.sub,
        uid: payload.user_id || payload.sub,
        email: payload.email || '',
        emailVerified: Boolean(payload.email_verified),
        name: payload.name || payload.email?.split('@')[0] || 'User',
      };
    }
  }

  // Fallback to local JWT verification
  const localPayload = jwt.verify(token, JWT_SECRET);
  return {
    ...localPayload,
    uid: localPayload.uid || localPayload.id,
    emailVerified: Boolean(localPayload.emailVerified),
  };
}

export function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      uid: user.uid || user.id,
      email: user.email,
      name: user.name,
      emailVerified: Boolean(user.email_verified),
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function requireVerifiedEmail(req, res, next) {
  if (!req.user?.emailVerified) {
    return res.status(403).json({
      code: 'EMAIL_NOT_VERIFIED',
      error: 'Please verify your email address before accessing protected Compressor features.',
    });
  }
  return next();
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  try {
    req.user = await verifyToken(token);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (token) {
    try {
      req.user = await verifyToken(token);
    } catch {
      req.user = null;
    }
  } else {
    req.user = null;
  }
  next();
}
