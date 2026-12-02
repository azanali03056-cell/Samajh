import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const firebaseConfig = require('../firebase-applet-config.json') as { projectId?: string };

interface FirebaseConfigFile {
  projectId?: string;
}

function loadProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  if (firebaseConfig?.projectId && firebaseConfig.projectId !== 'remixed-project-id') {
    return firebaseConfig.projectId;
  }
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseConfigFile;
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        return parsed.projectId;
      }
    } catch {
      // Fallback below
    }
  }
  return 'cs-poc-snpvgfginbtste2w0eqtsps';
}

function getAdminAuth() {
  const projectId = loadProjectId();
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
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
    const decoded = await getAdminAuth().verifyIdToken(idToken);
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
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch (err) {
    console.error('Firebase token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'آپ کا سیشن ختم ہو گیا ہے۔ براہ کرم دوبارہ سائن ان کریں۔',
      messageEnglish: 'Your session expired or is invalid. Please sign in again.',
    });
  }
}
