import { runDrafterAgent } from '../agents/drafterAgent.ts';
import { classifyGeminiError, sanitizeDiagnosticText } from '../geminiClient.ts';
import { sanitizeDraftReaderPayload } from '../../shared/validation.ts';
import {
  authenticateRequest,
  handleOptions,
  isMethod,
  readJsonBody,
  sendJson,
  setApiHeaders,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from './http.ts';

const MAX_JSON_BODY_BYTES = 200 * 1024;

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  setApiHeaders(res);
  if (handleOptions(req, res)) return;

  if (!isMethod(req, 'POST')) {
    sendJson(res, 405, {
      ok: false,
      messageUrdu: 'صرف POST درخواست کی اجازت ہے۔',
      messageEnglish: 'Method not allowed. Use POST.',
    });
    return;
  }

  try {
    const authResult = await authenticateRequest(req);
    if (!authResult.ok) {
      sendJson(res, authResult.statusCode, {
        ok: false,
        messageUrdu: authResult.messageUrdu,
        messageEnglish: authResult.messageEnglish,
      });
      return;
    }

    const bodyResult = await readJsonBody(req, MAX_JSON_BODY_BYTES);
    if (!bodyResult.ok) {
      sendJson(res, bodyResult.statusCode, {
        ok: false,
        messageUrdu: bodyResult.messageUrdu,
        messageEnglish: bodyResult.messageEnglish,
      });
      return;
    }

    const body = bodyResult.data;
    const sanitized = sanitizeDraftReaderPayload(body.reader);
    if (!sanitized.valid) {
      sendJson(res, 400, {
        ok: false,
        messageUrdu: sanitized.messageUrdu,
        messageEnglish: sanitized.messageEnglish,
      });
      return;
    }

    const draft = await runDrafterAgent({
      reader: sanitized.reader,
      userInstruction:
        typeof body.userInstruction === 'string' ? body.userInstruction.slice(0, 300) : undefined,
    });

    sendJson(res, 200, { ok: true, drafter: draft });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error(
      'Vercel draft handler error:',
      sanitizeDiagnosticText(err instanceof Error ? err.message : String(err))
    );
    sendJson(res, classified.statusCode, {
      ok: false,
      messageUrdu: classified.messageUrdu,
      messageEnglish: classified.messageEnglish,
    });
  }
}
