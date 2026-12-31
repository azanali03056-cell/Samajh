import {
  runOrchestrationPipeline,
  type OrchestratorProgressEvent,
} from '../agents/orchestrator.ts';
import {
  classifyGeminiError,
  GeminiUpstreamError,
  sanitizeDiagnosticText,
} from '../geminiClient.ts';
import { validateUploadMetadata } from '../../shared/validation.ts';
import {
  authenticateRequest,
  handleOptions,
  isMethod,
  readJsonBody,
  sendJson,
  setApiHeaders,
  writeNdjsonLine,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from './http.ts';

const MAX_JSON_BODY_BYTES = 15 * 1024 * 1024; // 15 MB raw guard (Vercel enforces 4.5 MB on Hobby/Pro)

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  setApiHeaders(res);
  if (handleOptions(req, res)) return;

  if (!isMethod(req, 'POST')) {
    sendJson(res, 405, {
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'صرف POST درخواست کی اجازت ہے۔',
      messageEnglish: 'Method not allowed. Use POST.',
      trace: [],
    });
    return;
  }

  let wantsStream = false;
  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  try {
    const authResult = await authenticateRequest(req);
    if (!authResult.ok) {
      sendJson(res, authResult.statusCode, {
        ok: false,
        reasonCode: 'VALIDATION_ERROR',
        messageUrdu: authResult.messageUrdu,
        messageEnglish: authResult.messageEnglish,
        trace: [],
      });
      return;
    }

    const bodyResult = await readJsonBody(req, MAX_JSON_BODY_BYTES);
    if (!bodyResult.ok) {
      sendJson(res, bodyResult.statusCode, {
        ok: false,
        reasonCode: 'VALIDATION_ERROR',
        messageUrdu: bodyResult.messageUrdu,
        messageEnglish: bodyResult.messageEnglish,
        trace: [],
      });
      return;
    }

    const body = bodyResult.data;
    wantsStream =
      body.stream === true ||
      String(req.headers.accept ?? '').includes('application/x-ndjson');

    if (
      typeof body.fileName !== 'string' ||
      typeof body.mimeType !== 'string' ||
      typeof body.base64Data !== 'string'
    ) {
      sendJson(res, 400, {
        ok: false,
        reasonCode: 'VALIDATION_ERROR',
        messageUrdu: 'دستاویز کی معلومات نامکمل ہیں۔ براہ کرم دوبارہ منتخب کریں۔',
        messageEnglish: 'Document payload is incomplete. Please select the file again.',
        trace: [],
      });
      return;
    }

    const cleanBase64 = body.base64Data.includes(',')
      ? body.base64Data.split(',')[1] ?? ''
      : body.base64Data;

    const buffer = Buffer.from(cleanBase64, 'base64');
    const validation = validateUploadMetadata({
      fileName: body.fileName,
      mimeType: body.mimeType,
      sizeBytes: buffer.length,
      bytes: new Uint8Array(buffer),
    });

    if (!validation.valid) {
      sendJson(res, 400, {
        ok: false,
        reasonCode: 'VALIDATION_ERROR',
        messageUrdu: validation.messageUrdu,
        messageEnglish: validation.messageEnglish,
        trace: [],
      });
      return;
    }

    let keepaliveTimer: ReturnType<typeof setInterval> | undefined;
    if (wantsStream) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      keepaliveTimer = setInterval(() => {
        if (!clientClosed) {
          writeNdjsonLine(res, { type: 'ping' });
        }
      }, 8_000);
    }

    const onProgress = wantsStream
      ? (event: OrchestratorProgressEvent) => {
          if (!clientClosed) {
            writeNdjsonLine(res, event);
          }
        }
      : undefined;

    let result;
    try {
      result = await runOrchestrationPipeline({
        base64Data: cleanBase64,
        mimeType: body.mimeType,
        includeAudio: body.includeAudio !== false,
        onProgress,
      });
    } finally {
      if (keepaliveTimer) {
        clearInterval(keepaliveTimer);
      }
    }

    if (wantsStream) {
      writeNdjsonLine(res, {
        type: 'result',
        statusCode: result.ok ? 200 : 422,
        payload: result,
      });
      if (!res.writableEnded) res.end();
      return;
    }

    sendJson(res, result.ok ? 200 : 422, result);
  } catch (err) {
    const classified = classifyGeminiError(err);
    const meta =
      err instanceof GeminiUpstreamError
        ? `stage=${err.diagnostics.stage} original=${err.diagnostics.originalModel} quota=${err.diagnostics.quotaCategory} fallback=${err.diagnostics.fallbackModel ?? 'none'} outcome=${err.diagnostics.finalOutcome} status=${err.status ?? 'ERR'} latencyMs=${err.latencyMs}`
        : sanitizeDiagnosticText(err instanceof Error ? err.message : String(err));
    console.error('Vercel analyze handler error:', meta);

    const payload = {
      ok: false as const,
      reasonCode: 'UPSTREAM_ERROR' as const,
      messageUrdu: classified.messageUrdu,
      messageEnglish: classified.messageEnglish,
      trace: [],
    };

    if (wantsStream && res.headersSent) {
      writeNdjsonLine(res, {
        type: 'result',
        statusCode: classified.statusCode,
        payload,
      });
      if (!res.writableEnded) res.end();
      return;
    }

    sendJson(res, classified.statusCode, payload);
  }
}
