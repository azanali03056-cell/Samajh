import type { AnalyzeDocumentResponse, DrafterOutput, ReaderOutput } from '../../shared/types.ts';
import { getFirebaseIdToken } from '../firebase/client.ts';

export type AnalyzeStageKey = 'reader' | 'explainer' | 'planner' | 'drafter' | 'voice';
export type AnalyzeStageStatus = 'running' | 'completed' | 'skipped' | 'failed';

export interface AnalyzeStageProgressEvent {
  type: 'stage';
  stage: AnalyzeStageKey;
  status: AnalyzeStageStatus;
}

type StreamMessage =
  | AnalyzeStageProgressEvent
  | { type: 'ping' }
  | { type: 'result'; statusCode: number; payload: AnalyzeDocumentResponse };

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function apiUrl(pathname: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${pathname}` : pathname;
}

function buildNonJsonResponseError(status: number, rawBody?: string): AnalyzeDocumentResponse {
  const snippet = rawBody ? rawBody.slice(0, 160).replace(/\s+/g, ' ').trim() : '';

  if (status === 413) {
    return {
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'فائل کا سائز سرور کی حد سے زیادہ ہے۔ براہ کرم 3 MB سے کم سائز کی PDF یا صفحے کی صاف تصویر اپ لوڈ کریں۔',
      messageEnglish: 'Uploaded file exceeds Vercel\'s serverless body size limit (4.5 MB). Please upload a PDF under 3 MB or a photo of the page.',
      trace: [],
    };
  }
  if (status === 404) {
    return {
      ok: false,
      reasonCode: 'UPSTREAM_ERROR',
      messageUrdu:
        'سرور API سروس (404) موصول نہیں ہوئی۔ Vercel پر نیا کوڈ گٹ ہب پر پش کر کے ری ڈپلائی کریں۔',
      messageEnglish:
        'API endpoint not found (HTTP 404). Ensure backend serverless function is deployed on Vercel.',
      trace: [],
    };
  }
  if (snippet.includes('FUNCTION_INVOCATION_FAILED')) {
    return {
      ok: false,
      reasonCode: 'UPSTREAM_ERROR',
      messageUrdu:
        'ورسل (Vercel) پر سرورلیس فنکشن شروع نہیں ہو سکا۔ گٹ ہب پر تازہ ترین کوڈ پش کریں اور Vercel ترتیبات میں GEMINI_API_KEY چیک کریں۔',
      messageEnglish:
        'Vercel Serverless Function invocation failed. Ensure latest code is pushed to GitHub, redeploy on Vercel, and verify GEMINI_API_KEY is configured in Vercel Project Settings.',
      trace: [],
    };
  }
  if (status === 502 || status === 503 || status === 504) {
    return {
      ok: false,
      reasonCode: 'UPSTREAM_ERROR',
      messageUrdu:
        'سرور سے جواب ملنے میں تاخیر ہوئی (گیٹ وے ٹائم آؤٹ)۔ براہ کرم دوبارہ کوشش کریں۔',
      messageEnglish: `Server gateway returned HTTP ${status}. Please retry in a moment.`,
      trace: [],
    };
  }
  return {
    ok: false,
    reasonCode: 'UPSTREAM_ERROR',
    messageUrdu: 'سرور سے غیر متوقع جواب موصول ہوا۔ براہ کرم دوبارہ کوشش کریں۔',
    messageEnglish: `Unexpected server response (HTTP ${status}): ${snippet || 'Non-JSON response'}.`,
    trace: [],
  };
}

async function safeParseJsonResponse<T>(res: Response): Promise<T> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error(`HTTP ${res.status}: Server returned non-JSON response.`);
  }
  return JSON.parse(trimmed) as T;
}

export async function analyzeDocumentApi(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  includeAudio?: boolean;
  timeoutMs?: number;
  onProgress?: (event: AnalyzeStageProgressEvent) => void;
}): Promise<AnalyzeDocumentResponse> {
  let token = '';
  try {
    token = await getFirebaseIdToken();
  } catch {
    return {
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'جاری رکھنے کے لیے براہ کرم Google سے سائن ان کریں۔',
      messageEnglish: 'Please sign in with Google to continue.',
      trace: [],
    };
  }

  const runRequest = async (useStream: boolean): Promise<AnalyzeDocumentResponse> => {
    const controller = new AbortController();
    const timeoutMs = params.timeoutMs ?? 120_000;
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(apiUrl('/api/documents/analyze'), {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: useStream ? 'application/x-ndjson, application/json' : 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileName: params.fileName,
          mimeType: params.mimeType,
          base64Data: params.base64Data,
          includeAudio: params.includeAudio,
          stream: useStream,
        }),
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (useStream && contentType.includes('application/x-ndjson') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let finalResult: AnalyzeDocumentResponse | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let newlineIndex = buffer.indexOf('\n');
          while (newlineIndex !== -1) {
            const line = buffer.slice(0, newlineIndex).trim();
            buffer = buffer.slice(newlineIndex + 1);
            if (line) {
              try {
                const parsed = JSON.parse(line) as StreamMessage;
                if (parsed.type === 'stage') {
                  params.onProgress?.(parsed);
                } else if (parsed.type === 'result') {
                  finalResult = parsed.payload;
                }
              } catch {
                // Ignore partial chunks
              }
            }
            newlineIndex = buffer.indexOf('\n');
          }
        }

        const trailing = buffer.trim();
        if (trailing) {
          try {
            const parsed = JSON.parse(trailing) as StreamMessage;
            if (parsed.type === 'stage') {
              params.onProgress?.(parsed);
            } else if (parsed.type === 'result') {
              finalResult = parsed.payload;
            }
          } catch {
            // Ignore malformed trailing
          }
        }

        if (finalResult) {
          return finalResult;
        }
        // If stream ended without finalResult, fall back below to direct standard JSON request
        throw new Error('STREAM_ENDED_WITHOUT_RESULT');
      }

      const rawText = (await res.text()).trim();
      if (!rawText) {
        return buildNonJsonResponseError(res.status, 'Empty server response');
      }

      try {
        const parsed = JSON.parse(rawText) as AnalyzeDocumentResponse;
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      } catch {
        return buildNonJsonResponseError(res.status, rawText);
      }

      return buildNonJsonResponseError(res.status, rawText);
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    // Attempt standard streaming first
    return await runRequest(true);
  } catch (firstErr) {
    if (firstErr instanceof DOMException && firstErr.name === 'AbortError') {
      return {
        ok: false,
        reasonCode: 'UPSTREAM_ERROR',
        messageUrdu:
          'دستاویز کے تجزیے میں وقت کی حد پوری ہو گئی۔ آپ کی فائل محفوظ ہے، براہ کرم دوبارہ کوشش کریں۔',
        messageEnglish:
          'Document analysis request timed out waiting for AI service. Your file is preserved — please retry.',
        trace: [],
      };
    }

    // If streaming failed due to serverless proxy buffering or chunked transfer drops, retry with clean standard JSON POST
    try {
      return await runRequest(false);
    } catch (secondErr) {
      if (secondErr instanceof DOMException && secondErr.name === 'AbortError') {
        return {
          ok: false,
          reasonCode: 'UPSTREAM_ERROR',
          messageUrdu:
            'دستاویز کے تجزیے میں وقت کی حد پوری ہو گئی۔ آپ کی فائل محفوظ ہے، براہ کرم دوبارہ کوشش کریں۔',
          messageEnglish:
            'Document analysis request timed out waiting for AI service. Your file is preserved — please retry.',
          trace: [],
        };
      }
      return {
        ok: false,
        reasonCode: 'UPSTREAM_ERROR',
        messageUrdu:
          'سرور سے رابطہ قائم نہیں ہو سکا۔ براہ کرم انٹرنیٹ یا Vercel ترتیبات چیک کریں۔',
        messageEnglish:
          secondErr instanceof Error
            ? secondErr.message
            : 'Connection to server failed. Please verify internet or deployment.',
        trace: [],
      };
    }
  }
}

export async function generateReplyDraftApi(params: {
  reader: Partial<ReaderOutput>;
  userInstruction?: string;
}): Promise<DrafterOutput> {
  const token = await getFirebaseIdToken();
  const res = await fetch(apiUrl('/api/documents/draft'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  const data = await safeParseJsonResponse<{
    ok: boolean;
    drafter?: DrafterOutput;
    messageUrdu?: string;
    messageEnglish?: string;
  }>(res);

  if (!res.ok || !data.ok || !data.drafter) {
    throw new Error(data.messageEnglish || 'Failed to generate Urdu reply draft.');
  }

  return data.drafter;
}

export async function generateUrduTtsApi(ttsScriptUrdu: string): Promise<string> {
  const token = await getFirebaseIdToken();
  const res = await fetch(apiUrl('/api/documents/tts'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ ttsScriptUrdu }),
  });

  const data = await safeParseJsonResponse<{
    ok: boolean;
    audioBase64Wav?: string;
    messageEnglish?: string;
  }>(res);

  if (!res.ok || !data.ok || !data.audioBase64Wav) {
    throw new Error(data.messageEnglish || 'Failed to generate Urdu audio.');
  }

  return data.audioBase64Wav;
}
