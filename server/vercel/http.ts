import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyFirebaseIdToken, type DecodedFirebaseToken } from '../auth.ts';

export interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse;
  json?: (payload: unknown) => void;
}

export function setApiHeaders(res: VercelLikeResponse): void {
  const origin = process.env.ALLOWED_ORIGIN || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
}

export function handleOptions(req: VercelLikeRequest, res: VercelLikeResponse): boolean {
  if (req.method === 'OPTIONS') {
    setApiHeaders(res);
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export function sendJson(res: VercelLikeResponse, statusCode: number, payload: unknown): void {
  if (res.writableEnded) return;
  if (!res.headersSent) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  res.end(JSON.stringify(payload));
}

export function writeNdjsonLine(res: VercelLikeResponse, payload: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`${JSON.stringify(payload)}\n`);
}

export function isMethod(req: VercelLikeRequest, expected: string): boolean {
  return (req.method || '').toUpperCase() === expected.toUpperCase();
}

export async function readJsonBody(
  req: VercelLikeRequest,
  maxBytes: number
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; statusCode: number; messageUrdu: string; messageEnglish: string }> {
  // Vercel's Node runtime may pre-parse JSON bodies into req.body
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return {
          ok: false,
          statusCode: 413,
          messageUrdu: 'فائل کا سائز بہت زیادہ ہے۔ براہ کرم چھوٹی تصویر یا PDF اپ لوڈ کریں۔',
          messageEnglish: 'Uploaded payload exceeds the serverless request size limit.',
        };
      }
      try {
        const parsed = JSON.parse(req.body) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { ok: true, data: parsed as Record<string, unknown> };
        }
      } catch {
        return {
          ok: false,
          statusCode: 400,
          messageUrdu: 'بھیجا گیا ڈیٹا درست فارمیٹ میں نہیں ہے۔ براہ کرم دوبارہ کوشش کریں۔',
          messageEnglish: 'Invalid JSON request payload.',
        };
      }
    } else if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      return { ok: true, data: req.body as Record<string, unknown> };
    }
    return {
      ok: false,
      statusCode: 400,
      messageUrdu: 'بھیجا گیا ڈیٹا درست فارمیٹ میں نہیں ہے۔ براہ کرم دوبارہ کوشش کریں۔',
      messageEnglish: 'Invalid JSON request payload.',
    };
  }

  // Fallback: read raw Node IncomingMessage stream
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (
      result:
        | { ok: true; data: Record<string, unknown> }
        | { ok: false; statusCode: number; messageUrdu: string; messageEnglish: string }
    ) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        finish({
          ok: false,
          statusCode: 413,
          messageUrdu: 'فائل کا سائز بہت زیادہ ہے۔ براہ کرم چھوٹی تصویر یا PDF اپ لوڈ کریں۔',
          messageEnglish: 'Uploaded payload exceeds the serverless request size limit.',
        });
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        finish({ ok: true, data: {} });
        return;
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          finish({ ok: true, data: parsed as Record<string, unknown> });
        } else {
          finish({
            ok: false,
            statusCode: 400,
            messageUrdu: 'بھیجا گیا ڈیٹا درست فارمیٹ میں نہیں ہے۔ براہ کرم دوبارہ کوشش کریں۔',
            messageEnglish: 'Invalid JSON request payload.',
          });
        }
      } catch {
        finish({
          ok: false,
          statusCode: 400,
          messageUrdu: 'بھیجا گیا ڈیٹا درست فارمیٹ میں نہیں ہے۔ براہ کرم دوبارہ کوشش کریں۔',
          messageEnglish: 'Invalid JSON request payload.',
        });
      }
    });

    req.on('error', () => {
      finish({
        ok: false,
        statusCode: 400,
        messageUrdu: 'درخواست پڑھنے میں مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں۔',
        messageEnglish: 'Failed to read request stream.',
      });
    });
  });
}

export async function authenticateRequest(
  req: VercelLikeRequest
): Promise<
  | { ok: true; user: DecodedFirebaseToken }
  | { ok: false; statusCode: number; messageUrdu: string; messageEnglish: string }
> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || authHeader.length > 8192 || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      statusCode: 401,
      messageUrdu: 'جاری رکھنے کے لیے براہ کرم Google سے سائن ان کریں۔',
      messageEnglish: 'Please sign in with Google to continue.',
    };
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    return {
      ok: false,
      statusCode: 401,
      messageUrdu: 'تصدیقی ٹوکن موجود نہیں ہے۔ دوبارہ سائن ان کریں۔',
      messageEnglish: 'Authentication token is missing. Please sign in again.',
    };
  }

  try {
    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded.email_verified) {
      return {
        ok: false,
        statusCode: 403,
        messageUrdu: 'براہ کرم تصدیق شدہ Google ای میل کے ساتھ سائن ان کریں۔',
        messageEnglish: 'Please sign in with a verified Google email account.',
      };
    }
    return { ok: true, user: decoded };
  } catch (err) {
    console.error('Firebase token verification error:', err instanceof Error ? err.message : err);
    return {
      ok: false,
      statusCode: 401,
      messageUrdu: 'آپ کا سیشن ختم ہو گیا ہے۔ براہ کرم دوبارہ سائن ان کریں۔',
      messageEnglish: 'Your session expired or is invalid. Please sign in again.',
    };
  }
}
