import { runVoiceAgent } from '../agents/voiceAgent.ts';
import { classifyGeminiError, sanitizeDiagnosticText } from '../geminiClient.ts';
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
    if (typeof body.ttsScriptUrdu !== 'string' || body.ttsScriptUrdu.trim().length === 0) {
      sendJson(res, 400, {
        ok: false,
        messageUrdu: 'آواز تیار کرنے کے لیے اردو متن موجود نہیں ہے۔',
        messageEnglish: 'Urdu explanation text is required for speech generation.',
      });
      return;
    }

    if (body.ttsScriptUrdu.length > 15_000) {
      sendJson(res, 400, {
        ok: false,
        messageUrdu: 'متن بہت طویل ہے۔',
        messageEnglish: 'Text exceeds maximum allowed length.',
      });
      return;
    }

    const voiceRes = await runVoiceAgent(body.ttsScriptUrdu);
    sendJson(res, 200, {
      ok: true,
      audioBase64Wav: voiceRes.audioBase64Wav,
      mimeType: voiceRes.mimeType,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error(
      'Vercel TTS handler error:',
      sanitizeDiagnosticText(err instanceof Error ? err.message : String(err))
    );
    sendJson(res, classified.statusCode, {
      ok: false,
      messageUrdu: classified.messageUrdu,
      messageEnglish: classified.messageEnglish,
    });
  }
}
