import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireFirebaseAuth, type AuthenticatedRequest } from './server/auth.ts';
import { runDrafterAgent } from './server/agents/drafterAgent.ts';
import {
  runOrchestrationPipeline,
  type OrchestratorProgressEvent,
} from './server/agents/orchestrator.ts';
import { runVoiceAgent } from './server/agents/voiceAgent.ts';
import {
  classifyGeminiError,
  GeminiUpstreamError,
  getConfiguredTtsModel,
  resolveTextModelConfig,
  sanitizeDiagnosticText,
} from './server/geminiClient.ts';
import { sanitizeDraftReaderPayload, validateUploadMetadata } from './shared/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

const largeUploadJson = express.json({ limit: '20mb' });
const standardJson = express.json({ limit: '100kb' });

const apiRouter = express.Router();

app.use((req, _res, next) => {
  const matched = (req.headers['x-matched-path'] || req.headers['x-now-route-matches']) as string | undefined;
  if (matched && typeof matched === 'string' && matched.startsWith('/api/')) {
    req.url = matched;
  }
  if (req.url.startsWith('/api/index.js')) {
    req.url = req.url.replace(/^\/api\/index\.js/, '/api') || '/api';
  } else if (req.url.startsWith('/api/index')) {
    req.url = req.url.replace(/^\/api\/index/, '/api') || '/api';
  } else if (req.url.startsWith('/documents/') || req.url === '/health') {
    req.url = `/api${req.url}`;
  }
  next();
});

apiRouter.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'samajh-api' });
});

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'samajh-api' });
});

apiRouter.post('/documents/analyze', largeUploadJson, requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const wantsStream =
    Boolean((req.body as { stream?: unknown } | undefined)?.stream === true) ||
    String(req.headers.accept ?? '').includes('application/x-ndjson');

  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  const writeNdjson = (obj: unknown) => {
    if (!clientClosed && !res.writableEnded) {
      res.write(`${JSON.stringify(obj)}\n`);
    }
  };

  try {
    const body = req.body as {
      fileName?: unknown;
      mimeType?: unknown;
      base64Data?: unknown;
      includeAudio?: unknown;
      stream?: unknown;
    };

    if (
      typeof body.fileName !== 'string' ||
      typeof body.mimeType !== 'string' ||
      typeof body.base64Data !== 'string'
    ) {
      res.status(400).json({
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
      res.status(400).json({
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
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      keepaliveTimer = setInterval(() => {
        writeNdjson({ type: 'ping' });
      }, 8_000);
    }

    const onProgress = wantsStream
      ? (event: OrchestratorProgressEvent) => {
          writeNdjson(event);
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
      writeNdjson({
        type: 'result',
        statusCode: result.ok ? 200 : 422,
        payload: result,
      });
      if (!res.writableEnded) res.end();
      return;
    }

    res.status(result.ok ? 200 : 422).json(result);
  } catch (err) {
    const classified = classifyGeminiError(err);
    const meta =
      err instanceof GeminiUpstreamError
        ? `stage=${err.diagnostics.stage} original=${err.diagnostics.originalModel} quota=${err.diagnostics.quotaCategory} fallback=${err.diagnostics.fallbackModel ?? 'none'} outcome=${err.diagnostics.finalOutcome} status=${err.status ?? 'ERR'} latencyMs=${err.latencyMs}`
        : sanitizeDiagnosticText(err instanceof Error ? err.message : String(err));
    console.error('Analyze endpoint error:', meta);
    const payload = {
      ok: false as const,
      reasonCode: 'UPSTREAM_ERROR' as const,
      messageUrdu: classified.messageUrdu,
      messageEnglish: classified.messageEnglish,
      trace: [],
    };

    if (wantsStream && res.headersSent) {
      writeNdjson({
        type: 'result',
        statusCode: classified.statusCode,
        payload,
      });
      if (!res.writableEnded) res.end();
      return;
    }

    res.status(classified.statusCode).json(payload);
  }
});

apiRouter.post('/documents/draft', standardJson, requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      reader?: unknown;
      userInstruction?: unknown;
    };

    const sanitized = sanitizeDraftReaderPayload(body.reader);
    if (!sanitized.valid) {
      res.status(400).json({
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

    res.json({ ok: true, drafter: draft });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('Draft endpoint error:', sanitizeDiagnosticText(err instanceof Error ? err.message : String(err)));
    res.status(classified.statusCode).json({
      ok: false,
      messageUrdu: classified.messageUrdu,
      messageEnglish: classified.messageEnglish,
    });
  }
});

apiRouter.post('/documents/tts', standardJson, requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { ttsScriptUrdu?: unknown };
    if (typeof body.ttsScriptUrdu !== 'string' || body.ttsScriptUrdu.trim().length === 0) {
      res.status(400).json({
        ok: false,
        messageUrdu: 'آواز تیار کرنے کے لیے اردو متن موجود نہیں ہے۔',
        messageEnglish: 'Urdu explanation text is required for speech generation.',
      });
      return;
    }

    if (body.ttsScriptUrdu.length > 15_000) {
      res.status(400).json({
        ok: false,
        messageUrdu: 'متن بہت طویل ہے۔',
        messageEnglish: 'Text exceeds maximum allowed length.',
      });
      return;
    }

    const voiceRes = await runVoiceAgent(body.ttsScriptUrdu);
    res.json({ ok: true, audioBase64Wav: voiceRes.audioBase64Wav, mimeType: voiceRes.mimeType });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('TTS endpoint error:', sanitizeDiagnosticText(err instanceof Error ? err.message : String(err)));
    res.status(classified.statusCode).json({
      ok: false,
      messageUrdu: classified.messageUrdu,
      messageEnglish: classified.messageEnglish,
    });
  }
});

// Mount on /api so all backend endpoints are scoped and root / serves the frontend SPA
app.use('/api', apiRouter);

// Ensure API routes always respond with JSON rather than falling through to HTML error pages
app.use('/api', (_req, res) => {
  res.status(404).json({
    ok: false,
    reasonCode: 'VALIDATION_ERROR',
    messageUrdu: 'مطلوبہ API سروس موجود نہیں ہے۔',
    messageEnglish: 'API endpoint not found.',
    trace: [],
  });
});

app.use(
  '/api',
  (
    err: { type?: string; status?: number; message?: string },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      res.status(413).json({
        ok: false,
        reasonCode: 'VALIDATION_ERROR',
        messageUrdu: 'فائل کا سائز 8 MB سے زیادہ ہے۔ براہ کرم چھوٹی تصویر یا PDF اپ لوڈ کریں۔',
        messageEnglish: 'Uploaded payload is too large. Please upload a file under 8 MB.',
        trace: [],
      });
      return;
    }
    if (err?.type === 'entity.parse.failed' || err?.status === 400) {
      res.status(400).json({
        ok: false,
        reasonCode: 'VALIDATION_ERROR',
        messageUrdu: 'بھیجا گیا ڈیٹا درست فارمیٹ میں نہیں ہے۔ براہ کرم دوبارہ کوشش کریں۔',
        messageEnglish: 'Invalid JSON request payload.',
        trace: [],
      });
      return;
    }
    console.error('API middleware error:', err?.message || err);
    res.status(err?.status && err.status >= 400 ? err.status : 500).json({
      ok: false,
      reasonCode: 'UPSTREAM_ERROR',
      messageUrdu: 'سرور پر عارضی خرابی پیش آئی۔ براہ کرم دوبارہ کوشش کریں۔',
      messageEnglish: 'Server encountered an unexpected API error. Please try again.',
      trace: [],
    });
  }
);

async function startServer() {
  if (process.env.VERCEL) {
    return;
  }

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const cfg = resolveTextModelConfig();
    console.log(
      `Samajh server running on http://localhost:${PORT} | Gemini primary=${cfg.primaryModel} (${cfg.primarySource}) fallbacks=[${cfg.fallbackModels.join(',')}] tts=${getConfiguredTtsModel()}`
    );
  });
}

if (!process.env.VERCEL && !process.env.VERCEL_ENV && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  startServer();
}

export default app;
