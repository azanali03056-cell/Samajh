import { GoogleGenAI, ThinkingLevel } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export { ThinkingLevel };

export const DEFAULT_PRIMARY_TEXT_MODEL = 'gemini-3.5-flash-lite';
// Verified via live capability tests (200 OK for text, PNG, and structured PDF Reader output).
// gemini-3.8-flash failed live capability tests (503/504) and gemini-4-hydrogen exhausted free-tier quota.
export const VERIFIED_FALLBACK_TEXT_MODELS = ['gemini-3.1-flash-lite'] as const;
export const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

// Backward-compatible constant aliases
export const TEXT_VISION_MODEL = DEFAULT_PRIMARY_TEXT_MODEL;
export const TTS_MODEL = DEFAULT_TTS_MODEL;

function normalizeModelId(model: string): string {
  return model.trim().replace(/^models\//, '');
}

function isLegacyHydrogenModel(model: string): boolean {
  return normalizeModelId(model).toLowerCase() === 'gemini-4-hydrogen';
}

export interface ResolvedTextModelConfig {
  primaryModel: string;
  primarySource: 'GEMINI_PRIMARY_MODEL' | 'GEMINI_TEXT_MODEL' | 'default';
  fallbackModels: string[];
  fallbackSource: 'GEMINI_FALLBACK_MODELS' | 'default';
  ignoredLegacyHydrogenAlias: boolean;
}

/**
 * Explicit model configuration precedence:
 * 1. GEMINI_PRIMARY_MODEL (highest precedence)
 * 2. GEMINI_TEXT_MODEL (backward-compatible alias; legacy gemini-4-hydrogen ignored unless GEMINI_ALLOW_LEGACY_HYDROGEN="true")
 * 3. Built-in default: gemini-3.5-flash-lite
 *
 * Fallbacks:
 * 1. GEMINI_FALLBACK_MODELS (comma-separated)
 * 2. Built-in default: gemini-3.1-flash-lite
 */
export function resolveTextModelConfig(
  env: Record<string, string | undefined> = process.env
): ResolvedTextModelConfig {
  const allowLegacyHydrogen = env.GEMINI_ALLOW_LEGACY_HYDROGEN === 'true';
  const explicitPrimary = normalizeModelId(env.GEMINI_PRIMARY_MODEL || '');
  const legacyAlias = normalizeModelId(env.GEMINI_TEXT_MODEL || '');

  let primaryModel = DEFAULT_PRIMARY_TEXT_MODEL;
  let primarySource: ResolvedTextModelConfig['primarySource'] = 'default';
  let ignoredLegacyHydrogenAlias = false;

  if (explicitPrimary) {
    if (isLegacyHydrogenModel(explicitPrimary) && !allowLegacyHydrogen) {
      ignoredLegacyHydrogenAlias = true;
    } else {
      primaryModel = explicitPrimary;
      primarySource = 'GEMINI_PRIMARY_MODEL';
    }
  } else if (legacyAlias) {
    if (isLegacyHydrogenModel(legacyAlias) && !allowLegacyHydrogen) {
      ignoredLegacyHydrogenAlias = true;
    } else {
      primaryModel = legacyAlias;
      primarySource = 'GEMINI_TEXT_MODEL';
    }
  }

  const rawFallbacks = env.GEMINI_FALLBACK_MODELS;
  const fallbackSource: ResolvedTextModelConfig['fallbackSource'] =
    rawFallbacks !== undefined ? 'GEMINI_FALLBACK_MODELS' : 'default';

  const rawList =
    rawFallbacks !== undefined
      ? rawFallbacks
          .split(',')
          .map(normalizeModelId)
          .filter(Boolean)
      : [...VERIFIED_FALLBACK_TEXT_MODELS];

  const seen = new Set<string>([primaryModel]);
  const fallbackModels: string[] = [];
  for (const candidate of rawList) {
    if (isLegacyHydrogenModel(candidate) && !allowLegacyHydrogen) {
      continue;
    }
    if (!seen.has(candidate)) {
      seen.add(candidate);
      fallbackModels.push(candidate);
    }
  }

  return {
    primaryModel,
    primarySource,
    fallbackModels,
    fallbackSource,
    ignoredLegacyHydrogenAlias,
  };
}

export function getConfiguredPrimaryTextModel(
  env: Record<string, string | undefined> = process.env
): string {
  return resolveTextModelConfig(env).primaryModel;
}

export function getConfiguredFallbackTextModels(
  env: Record<string, string | undefined> = process.env
): string[] {
  return resolveTextModelConfig(env).fallbackModels;
}

export function getConfiguredTextModelChain(
  env: Record<string, string | undefined> = process.env
): string[] {
  const cfg = resolveTextModelConfig(env);
  return [cfg.primaryModel, ...cfg.fallbackModels];
}

export function getConfiguredTtsModel(
  env: Record<string, string | undefined> = process.env
): string {
  return normalizeModelId(env.GEMINI_TTS_MODEL || '') || DEFAULT_TTS_MODEL;
}

let cachedApiKey: string | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
        // Disable internal 5x SDK retries so application routing controls attempts, jitter, and fallback cleanly.
        retryOptions: {
          attempts: 1,
        },
      },
    });
  }
  return cachedClient;
}

export function getErrorStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const candidate = (err as { status?: unknown; code?: unknown }).status;
  if (typeof candidate === 'number' && Number.isFinite(candidate)) {
    return candidate;
  }
  if ('originalError' in err) {
    return getErrorStatus((err as { originalError?: unknown }).originalError);
  }
  return null;
}

export function sanitizeDiagnosticText(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_\-]+/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

export type QuotaCategory =
  | 'none'
  | 'model_free_tier_requests'
  | 'account_billing_or_payment'
  | 'prepaid_balance_exhausted'
  | 'project_spend_cap'
  | 'generic_rate_limit';

export interface GeminiAttemptRecord {
  stage: string;
  model: string;
  attempt: number;
  status: number | null;
  quotaCategory?: QuotaCategory;
  latencyMs: number;
  ok: boolean;
  error?: string;
}

export interface GeminiRoutingDiagnostics {
  stage: string;
  originalModel: string;
  modelUsed: string | null;
  fallbackModel: string | null;
  quotaCategory: QuotaCategory;
  finalOutcome: 'succeeded_primary' | 'recovered_via_fallback' | 'failed';
  attempts: GeminiAttemptRecord[];
}

export class GeminiUpstreamError extends Error {
  readonly stage: string;
  readonly model: string;
  readonly attempt: number;
  readonly latencyMs: number;
  readonly status: number | null;
  readonly quotaCategory: QuotaCategory;
  readonly diagnostics: GeminiRoutingDiagnostics;
  readonly attempts: GeminiAttemptRecord[];
  readonly originalError: unknown;

  constructor(params: {
    stage: string;
    model: string;
    attempt: number;
    latencyMs: number;
    status: number | null;
    quotaCategory: QuotaCategory;
    diagnostics: GeminiRoutingDiagnostics;
    attempts: GeminiAttemptRecord[];
    originalError: unknown;
  }) {
    const rawMsg =
      params.originalError instanceof Error
        ? params.originalError.message
        : String(params.originalError);
    super(rawMsg);
    this.name = 'GeminiUpstreamError';
    this.stage = params.stage;
    this.model = params.model;
    this.attempt = params.attempt;
    this.latencyMs = params.latencyMs;
    this.status = params.status;
    this.quotaCategory = params.quotaCategory;
    this.diagnostics = params.diagnostics;
    this.attempts = params.attempts;
    this.originalError = params.originalError;
  }
}

function collectErrorDetailStrings(err: unknown, depth = 0, out: string[] = []): string[] {
  if (depth > 4 || err == null) return out;
  if (typeof err === 'string') {
    out.push(err);
    const trimmed = err.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        collectErrorDetailStrings(parsed, depth + 1, out);
      } catch {
        // Ignore non-JSON string
      }
    }
    return out;
  }
  if (Array.isArray(err)) {
    for (const item of err) {
      collectErrorDetailStrings(item, depth + 1, out);
    }
    return out;
  }
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    for (const key of [
      'message',
      'status',
      'reason',
      'quotaMetric',
      'quotaId',
      'domain',
      'details',
      'violations',
      'quotaDimensions',
      'error',
      'cause',
      'model',
    ]) {
      if (key in obj && obj[key] !== undefined) {
        if (typeof obj[key] === 'string' || typeof obj[key] === 'number') {
          out.push(`${key}:${String(obj[key])}`);
        } else {
          collectErrorDetailStrings(obj[key], depth + 1, out);
        }
      }
    }
  }
  return out;
}

export function inspectQuotaErrorCategory(err: unknown): QuotaCategory {
  const status = getErrorStatus(err);
  const fullText = collectErrorDetailStrings(err).join(' \n ');
  const upper = fullText.toUpperCase();

  const looksQuotaOrBilling =
    status === 429 ||
    status === 402 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('QUOTA') ||
    upper.includes('PAYMENT_REQUIRED') ||
    upper.includes('BILLING_DISABLED') ||
    upper.includes('SPEND_CAP') ||
    upper.includes('PREPAID');

  if (!looksQuotaOrBilling) {
    return 'none';
  }

  // Account-level billing / payment / credit / project spend-cap errors must NEVER fail over silently.
  if (
    status === 402 ||
    upper.includes('PAYMENT_REQUIRED') ||
    upper.includes('PAYMENT REQUIRED') ||
    upper.includes('PAYMENT_METHOD') ||
    upper.includes('PAYMENT METHOD') ||
    upper.includes('DELINQUENT') ||
    upper.includes('INVOICE') ||
    upper.includes('BILLING_DISABLED') ||
    upper.includes('BILLING NOT ENABLED') ||
    upper.includes('BILLING_NOT_ACTIVE') ||
    upper.includes('ENABLE_BILLING') ||
    upper.includes('ACCOUNT_BILLING') ||
    upper.includes('BILLING ACCOUNT')
  ) {
    return 'account_billing_or_payment';
  }

  if (
    upper.includes('PREPAID') ||
    upper.includes('CREDIT_EXHAUSTED') ||
    upper.includes('INSUFFICIENT_BALANCE') ||
    upper.includes('OUT_OF_CREDITS') ||
    upper.includes('CREDIT_BALANCE')
  ) {
    return 'prepaid_balance_exhausted';
  }

  if (
    upper.includes('SPEND_CAP') ||
    upper.includes('SPEND CAP') ||
    upper.includes('SPEND_LIMIT') ||
    upper.includes('SPEND LIMIT') ||
    upper.includes('BUDGET_CAP') ||
    upper.includes('BUDGET_EXCEEDED') ||
    upper.includes('BUDGET EXCEEDED') ||
    upper.includes('PROJECT_SPEND') ||
    upper.includes('BILLING_CAP') ||
    upper.includes('COST_CAP') ||
    upper.includes('COST_LIMIT')
  ) {
    return 'project_spend_cap';
  }

  // Explicit model-specific free-tier request quota exhaustion (e.g. generate_content_free_tier_requests)
  const hasExplicitFreeTierModelMetric =
    upper.includes('GENERATE_CONTENT_FREE_TIER_REQUESTS') ||
    upper.includes('GENERATE_CONTENT_FREE_TIER') ||
    upper.includes('PERPROJECTPERMODEL-FREETIER') ||
    (upper.includes('FREE_TIER') && upper.includes('MODEL:'));

  if (hasExplicitFreeTierModelMetric) {
    return 'model_free_tier_requests';
  }

  return 'generic_rate_limit';
}

export type FailureRoutingAction =
  | 'retry_same_then_fallback'
  | 'fallback_once_immediately'
  | 'fail_fast';

export function evaluateFailureAction(err: unknown): {
  action: FailureRoutingAction;
  quotaCategory: QuotaCategory;
} {
  const status = getErrorStatus(err);
  const fullText = collectErrorDetailStrings(err).join(' \n ');
  const upper = fullText.toUpperCase();

  // Fail fast on auth, bad input, missing model, and safety blocks
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    upper.includes('GEMINI_API_KEY IS NOT CONFIGURED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('UNAUTHENTICATED') ||
    upper.includes('INVALID_ARGUMENT') ||
    upper.includes('NOT_FOUND') ||
    upper.includes('SAFETY') ||
    upper.includes('PROHIBITED') ||
    upper.includes('BLOCKED')
  ) {
    return { action: 'fail_fast', quotaCategory: 'none' };
  }

  const quotaCategory = inspectQuotaErrorCategory(err);
  if (quotaCategory === 'model_free_tier_requests') {
    return { action: 'fallback_once_immediately', quotaCategory };
  }
  if (quotaCategory !== 'none') {
    return { action: 'fail_fast', quotaCategory };
  }

  if (
    status === 503 ||
    status === 504 ||
    status === 502 ||
    status === 500 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('TIMED OUT') ||
    upper.includes('ABORT') ||
    upper.includes('INTERNAL') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ENOTFOUND')
  ) {
    return { action: 'retry_same_then_fallback', quotaCategory: 'none' };
  }

  return { action: 'fail_fast', quotaCategory: 'none' };
}

export function isCapacityOrTransientError(err: unknown): boolean {
  return evaluateFailureAction(err).action === 'retry_same_then_fallback';
}

export interface ModelRoutingOptions {
  models?: string[];
  maxRetriesPerModel?: number;
  baseDelayMs?: number;
  perAttemptTimeoutMs?: number;
  timeoutMessage?: string;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
}

export interface ModelRoutingResult<T> {
  value: T;
  modelUsed: string;
  attempts: GeminiAttemptRecord[];
  diagnostics: GeminiRoutingDiagnostics;
}

export async function runWithAbortTimeout<T>(
  timeoutMs: number,
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMessage: string
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error(timeoutMessage), { status: 504 }));
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation(controller.signal), timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function executeWithModelRouting<T>(
  stage: string,
  operation: (model: string, abortSignal: AbortSignal) => Promise<T>,
  options: ModelRoutingOptions = {}
): Promise<ModelRoutingResult<T>> {
  const models =
    options.models && options.models.length > 0 ? options.models : getConfiguredTextModelChain();
  const originalModel = models[0] ?? DEFAULT_PRIMARY_TEXT_MODEL;
  const maxRetriesPerModel = Math.max(0, Math.min(2, options.maxRetriesPerModel ?? 2));
  const baseDelayMs = options.baseDelayMs ?? 500;
  const perAttemptTimeoutMs = options.perAttemptTimeoutMs ?? 20_000;
  const timeoutMessage = options.timeoutMessage ?? `${stage} stage timed out.`;
  const sleepFn =
    options.sleepFn ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const randomFn = options.randomFn ?? Math.random;

  const attempts: GeminiAttemptRecord[] = [];
  let lastError: unknown;
  let lastQuotaCategory: QuotaCategory = 'none';
  let lastFallbackModel: string | null = null;
  let lastAttemptMeta: { model: string; attempt: number; latencyMs: number; status: number | null } = {
    model: originalModel,
    attempt: 1,
    latencyMs: 0,
    status: null,
  };

  for (let modelIdx = 0; modelIdx < models.length; modelIdx++) {
    const model = models[modelIdx];
    if (modelIdx > 0) {
      lastFallbackModel = model;
    }

    for (let attempt = 1; attempt <= maxRetriesPerModel + 1; attempt++) {
      const startedAt = Date.now();
      try {
        const value = await runWithAbortTimeout(
          perAttemptTimeoutMs,
          (abortSignal) => operation(model, abortSignal),
          timeoutMessage
        );
        const latencyMs = Date.now() - startedAt;
        attempts.push({
          stage,
          model,
          attempt,
          status: 200,
          latencyMs,
          ok: true,
        });

        const finalOutcome: GeminiRoutingDiagnostics['finalOutcome'] =
          modelIdx > 0 ? 'recovered_via_fallback' : 'succeeded_primary';
        const diagnostics: GeminiRoutingDiagnostics = {
          stage,
          originalModel,
          modelUsed: model,
          fallbackModel: modelIdx > 0 ? model : null,
          quotaCategory: lastQuotaCategory,
          finalOutcome,
          attempts,
        };

        if (modelIdx > 0 || attempt > 1) {
          console.info(
            `[Gemini] stage=${stage} originalModel=${originalModel} fallbackModel=${modelIdx > 0 ? model : 'none'} quotaCategory=${lastQuotaCategory} attempt=${attempt} status=200 latencyMs=${latencyMs} outcome=${finalOutcome}`
          );
        }

        return { value, modelUsed: model, attempts, diagnostics };
      } catch (err) {
        const latencyMs = Date.now() - startedAt;
        const status = getErrorStatus(err);
        const rawMsg = err instanceof Error ? err.message : String(err);
        const sanitized = sanitizeDiagnosticText(rawMsg);
        const decision = evaluateFailureAction(err);

        lastError = err;
        if (decision.quotaCategory !== 'none') {
          lastQuotaCategory = decision.quotaCategory;
        }
        lastAttemptMeta = { model, attempt, latencyMs, status };
        attempts.push({
          stage,
          model,
          attempt,
          status,
          quotaCategory: decision.quotaCategory,
          latencyMs,
          ok: false,
          error: sanitized,
        });

        console.warn(
          `[Gemini] stage=${stage} model=${model} attempt=${attempt} status=${status ?? 'ERR'} quotaCategory=${decision.quotaCategory} action=${decision.action} latencyMs=${latencyMs} error=${sanitized}`
        );

        if (decision.action === 'fail_fast') {
          const diagnostics: GeminiRoutingDiagnostics = {
            stage,
            originalModel,
            modelUsed: null,
            fallbackModel: lastFallbackModel,
            quotaCategory: lastQuotaCategory,
            finalOutcome: 'failed',
            attempts,
          };
          throw new GeminiUpstreamError({
            stage,
            model,
            attempt,
            latencyMs,
            status,
            quotaCategory: lastQuotaCategory,
            diagnostics,
            attempts,
            originalError: err,
          });
        }

        if (decision.action === 'fallback_once_immediately') {
          // Do NOT retry the same model for model-specific free-tier quota exhaustion; immediately advance to next verified model.
          break;
        }

        // retry_same_then_fallback (503 / transient capacity failure)
        if (attempt <= maxRetriesPerModel) {
          const expDelay = baseDelayMs * Math.pow(2, attempt - 1);
          const jitterDelay = Math.max(1, Math.round(expDelay * (0.5 + randomFn() * 0.5)));
          await sleepFn(jitterDelay);
        }
      }
    }
  }

  const diagnostics: GeminiRoutingDiagnostics = {
    stage,
    originalModel,
    modelUsed: null,
    fallbackModel: lastFallbackModel,
    quotaCategory: lastQuotaCategory,
    finalOutcome: 'failed',
    attempts,
  };

  throw new GeminiUpstreamError({
    stage,
    model: lastAttemptMeta.model,
    attempt: lastAttemptMeta.attempt,
    latencyMs: lastAttemptMeta.latencyMs,
    status: lastAttemptMeta.status,
    quotaCategory: lastQuotaCategory,
    diagnostics,
    attempts,
    originalError: lastError,
  });
}

// Legacy single-model retry helper retained cleanly without nested SDK retries (used by Voice)
export async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 500
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt === maxRetries || !isCapacityOrTransientError(error)) {
        throw error;
      }
      const expDelay = baseDelayMs * Math.pow(2, attempt);
      const jitterDelay = Math.max(1, Math.round(expDelay * (0.5 + Math.random() * 0.5)));
      await new Promise((resolve) => setTimeout(resolve, jitterDelay));
    }
  }
  throw lastError;
}

export function parseJsonSafely<T>(rawText: string, agentName: string): T {
  let cleaned = rawText.trim();
  if (!cleaned) {
    throw new Error(`${agentName} agent returned an empty response.`);
  }

  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    throw new Error(
      `${agentName} agent returned invalid JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

export function classifyGeminiError(err: unknown): {
  statusCode: number;
  messageUrdu: string;
  messageEnglish: string;
} {
  const upstream = err instanceof GeminiUpstreamError ? err : null;
  const rootErr = upstream ? upstream.originalError : err;
  const status = getErrorStatus(rootErr);
  const quotaCategory = upstream ? upstream.quotaCategory : inspectQuotaErrorCategory(rootErr);
  const msg = rootErr instanceof Error ? rootErr.message : String(rootErr);
  const upper = msg.toUpperCase();
  const safeDetail = sanitizeDiagnosticText(msg);

  const diagSummary = upstream
    ? `[${upstream.diagnostics.stage} original=${upstream.diagnostics.originalModel} quota=${upstream.diagnostics.quotaCategory} fallback=${upstream.diagnostics.fallbackModel ?? 'none'} outcome=${upstream.diagnostics.finalOutcome}] `
    : '';

  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return {
      statusCode: 503,
      messageUrdu:
        'سرور پر Gemini API کلید ترتیب نہیں دی گئی ہے۔ براہ کرم Vercel Environment Variables یا ترتیبات میں GEMINI_API_KEY شامل کریں اور ری ڈپلائی کریں۔',
      messageEnglish:
        'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Vercel Project Settings > Environment Variables (or Settings > Secrets) and redeploy.',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('UNAUTHENTICATED')
  ) {
    return {
      statusCode: 502,
      messageUrdu:
        'Gemini API کلید درست نہیں یا اس کی اجازت محدود ہے۔ براہ کرم ترتیبات میں اپنی API کلید چیک کریں۔',
      messageEnglish: `${diagSummary}Gemini API key is invalid or lacks permission.`,
    };
  }

  if (
    quotaCategory === 'account_billing_or_payment' ||
    quotaCategory === 'prepaid_balance_exhausted' ||
    quotaCategory === 'project_spend_cap'
  ) {
    return {
      statusCode: status === 402 ? 402 : 429,
      messageUrdu:
        'AI سروس کے اکاؤنٹ کی بلنگ، بیلنس یا پروجیکٹ خرچ کی حد پوری ہو گئی ہے۔ آپ کی دستاویز محفوظ ہے، براہ کرم بلنگ کی ترتیب چیک کریں۔',
      messageEnglish: `${diagSummary}Gemini account billing, prepaid balance, or project spend cap blocked this request (${quotaCategory}): ${safeDetail}`,
    };
  }

  if (status === 429 || quotaCategory === 'model_free_tier_requests' || quotaCategory === 'generic_rate_limit') {
    return {
      statusCode: 429,
      messageUrdu:
        'اس وقت AI ماڈلز کی مفت یا مقررہ درخواست حد پوری ہو چکی ہے۔ آپ کی دستاویز محفوظ ہے، براہ کرم تھوڑی دیر بعد دوبارہ کوشش کریں۔',
      messageEnglish: `${diagSummary}Gemini request quota exceeded (${quotaCategory}): ${safeDetail}`,
    };
  }

  if (status === 404 || upper.includes('NOT_FOUND')) {
    return {
      statusCode: 502,
      messageUrdu:
        'منتخب AI ماڈل اس وقت دستیاب نہیں ہے۔ براہ کرم سروس ترتیب چیک کریں۔',
      messageEnglish: `${diagSummary}Configured AI model was not found upstream (404).`,
    };
  }

  if (status === 400 || upper.includes('INVALID_ARGUMENT')) {
    return {
      statusCode: 400,
      messageUrdu:
        'دستاویز کی فائل یا فارمیٹ AI سروس پڑھ نہیں سکی۔ براہ کرم صاف JPG یا PNG تصویر دوبارہ اپ لوڈ کریں۔',
      messageEnglish: `${diagSummary}Document request could not be processed by Gemini (400): ${safeDetail}`,
    };
  }

  if (upper.includes('SAFETY') || upper.includes('PROHIBITED') || upper.includes('BLOCKED')) {
    return {
      statusCode: 422,
      messageUrdu:
        'حفاظتی پالیسی کی وجہ سے اس دستاویز کا جواب تیار نہیں ہو سکا۔ براہ کرم صرف سرکاری یا بینک نوٹس اپ لوڈ کریں۔',
      messageEnglish: `${diagSummary}The document could not be processed due to content safety restrictions.`,
    };
  }

  if (upper.includes('EMPTY RESPONSE') || upper.includes('INVALID JSON')) {
    return {
      statusCode: 502,
      messageUrdu:
        'AI سروس سے دستاویز کا واضح جواب موصول نہیں ہو سکا۔ براہ کرم دوبارہ کوشش کریں۔',
      messageEnglish: `${diagSummary}Upstream AI returned an incomplete structured response (${safeDetail}).`,
    };
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('TIMED OUT') ||
    upper.includes('ABORT') ||
    upper.includes('INTERNAL') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('ECONNRESET')
  ) {
    return {
      statusCode: status === 504 ? 504 : 503,
      messageUrdu:
        'AI سروس اس وقت زیادہ بوجھ کی وجہ سے عارضی طور پر مصروف ہے۔ آپ کی دستاویز محفوظ ہے، براہ کرم چند لمحوں بعد دوبارہ کوشش کریں۔',
      messageEnglish: `${diagSummary}Gemini upstream service unavailable (${status ? `HTTP ${status}` : 'upstream busy'}): ${safeDetail}`,
    };
  }

  return {
    statusCode: 500,
    messageUrdu:
      'دستاویز پڑھنے کے دوران سروس میں عارضی خرابی پیش آئی۔ آپ کی دستاویز محفوظ ہے، براہ کرم تھوڑی دیر بعد دوبارہ کوشش کریں۔',
    messageEnglish: safeDetail
      ? `${diagSummary}Document analysis failed: ${safeDetail}`
      : `${diagSummary}Document analysis service encountered a temporary error. Please try again shortly.`,
  };
}
