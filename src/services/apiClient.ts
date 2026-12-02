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

function buildNonJsonResponseError(status: number): AnalyzeDocumentResponse {
  if (status === 413) {
    return {
      ok: false,
      reasonCode: 'VALIDATION_ERROR',
      messageUrdu: 'فائل کا سائز بہت زیادہ ہے۔ براہ کرم 8 MB سے کم سائز کی صاف تصویر یا PDF اپ لوڈ کریں۔',
      messageEnglish: 'Uploaded file exceeds server request size limit. Please use a file under 8 MB.',
      trace: [],
    };
  }
  if (status === 404) {
    return {
      ok: false,
      reasonCode: 'UPSTREAM_ERROR',
      messageUrdu:
        'سرور API سروس (404) موصول نہیں ہوئی۔ Vercel پر نیا کوڈ (api/ فولڈر) گٹ ہب پر پش کر کے ری ڈپلائی کریں۔',
      messageEnglish:
        'API endpoint not found (HTTP 404). Ensure backend serverless function (api/ folder) is deployed.',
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
    messageEnglish: `Unexpected non-JSON server response (HTTP ${status}).`,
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
  const token = await getFirebaseIdToken();
  const controller = new AbortController();
  const timeoutMs = params.timeoutMs ?? 120_000;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch('/api/documents/analyze', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson, application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        fileName: params.fileName,
        mimeType: params.mimeType,
        base64Data: params.base64Data,
        includeAudio: params.includeAudio,
        stream: true,
      }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/x-ndjson') && res.body) {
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
            const parsed = JSON.parse(line) as StreamMessage;
            if (parsed.type === 'stage') {
              params.onProgress?.(parsed);
            } else if (parsed.type === 'result') {
              finalResult = parsed.payload;
            }
          }
          newlineIndex = buffer.indexOf('\n');
        }
      }

      const trailing = buffer.trim();
      if (trailing) {
        const parsed = JSON.parse(trailing) as StreamMessage;
        if (parsed.type === 'stage') {
          params.onProgress?.(parsed);
        } else if (parsed.type === 'result') {
          finalResult = parsed.payload;
        }
      }

      if (!finalResult) {
        throw new Error('Document analysis stream ended before returning a result.');
      }
      return finalResult;
    }

    const rawText = (await res.text()).trim();
    if (!rawText || rawText.startsWith('<')) {
      return buildNonJsonResponseError(res.status);
    }

    return JSON.parse(rawText) as AnalyzeDocumentResponse;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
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
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function generateReplyDraftApi(params: {
  reader: Partial<ReaderOutput>;
  userInstruction?: string;
}): Promise<DrafterOutput> {
  const token = await getFirebaseIdToken();
  const res = await fetch('/api/documents/draft', {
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
  const res = await fetch('/api/documents/tts', {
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
