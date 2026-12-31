import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const DEFAULT_FIREBASE_PROJECT_ID = 'cs-poc-snpvgfginbtste2w0eqtsps';
let cachedProjectId: string | null = null;

function loadProjectId(): string {
  if (cachedProjectId) {
    return cachedProjectId;
  }
  const envProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  if (envProjectId) {
    cachedProjectId = envProjectId;
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        cachedProjectId = parsed.projectId;
        return cachedProjectId;
      }
    }
  } catch {
    // Fallback below
  }
  cachedProjectId = DEFAULT_FIREBASE_PROJECT_ID;
  return cachedProjectId;
}

export function getResolvedFirebaseProjectId(): string {
  return loadProjectId();
}

interface GooglePublicKeysCache {
  keys: Record<string, string>;
  expiresAt: number;
}

let cachedKeys: GooglePublicKeysCache | null = null;

async function fetchGooglePublicKeys(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedKeys && cachedKeys.expiresAt > now) {
    return cachedKeys.keys;
  }

  try {
    const res = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
    );
    if (!res.ok) {
      throw new Error(`Failed to fetch Google auth keys (HTTP ${res.status})`);
    }

    const cacheHeader = res.headers.get('cache-control') || '';
    const maxAgeMatch = cacheHeader.match(/max-age=(\d+)/);
    const ttlSeconds = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;

    const keys = (await res.json()) as Record<string, string>;
    cachedKeys = {
      keys,
      expiresAt: now + ttlSeconds * 1000,
    };
    return keys;
  } catch (err) {
    if (cachedKeys) {
      return cachedKeys.keys;
    }
    throw err;
  }
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

export interface DecodedFirebaseToken {
  uid: string;
  email?: string;
  email_verified?: boolean;
  aud: string;
  iss: string;
  sub: string;
  exp: number;
  iat: number;
}

export async function verifyFirebaseIdToken(token: string): Promise<DecodedFirebaseToken> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Token does not have 3 JWT segments.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: DecodedFirebaseToken;

  try {
    header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string; kid?: string };
    payload = JSON.parse(base64UrlDecode(payloadB64)) as DecodedFirebaseToken;
  } catch {
    throw new Error('Failed to parse JWT header or payload.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid JWT algorithm or missing key ID (kid).');
  }

  const projectId = loadProjectId();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new Error(`Token audience (${payload.aud}) does not match project ID (${projectId}).`);
  }

  if (payload.iss !== expectedIssuer) {
    throw new Error(`Token issuer (${payload.iss}) does not match expected (${expectedIssuer}).`);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < nowSec) {
    throw new Error('Firebase ID token has expired.');
  }

  const publicKeys = await fetchGooglePublicKeys();
  const cert = publicKeys[header.kid];
  if (!cert) {
    throw new Error(`Google certificate for kid "${header.kid}" not found.`);
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const signatureBuffer = Buffer.from(sigB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const isValid = verifier.verify(cert, signatureBuffer);

  if (!isValid) {
    throw new Error('Cryptographic signature verification failed.');
  }

  return payload;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified: boolean;
  };
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || authHeader.length > 8192 || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'جاری رکھنے کے لیے براہ کرم Google سے سائن ان کریں۔',
      messageEnglish: 'Please sign in with Google to continue.',
    });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'تصدیقی ٹوکن موجود نہیں ہے۔ دوبارہ سائن ان کریں۔',
      messageEnglish: 'Authentication token is missing. Please sign in again.',
    });
    return;
  }

  try {
    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded.email_verified) {
      res.status(403).json({
        ok: false,
        reasonCode: 'VALIDATION_ERROR',
        messageUrdu: 'براہ کرم تصدیق شدہ Google ای میل کے ساتھ سائن ان کریں۔',
        messageEnglish: 'Please sign in with a verified Google email account.',
      });
      return;
    }

    req.user = {
      uid: decoded.sub || decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch (err) {
    console.error('Firebase token verification error:', err instanceof Error ? err.message : err);
    res.status(401).json({
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'آپ کا سیشن ختم ہو گیا ہے۔ براہ کرم دوبارہ سائن ان کریں۔',
      messageEnglish: 'Your session expired or is invalid. Please sign in again.',
    });
  }
}
