import type {
  AgentTraceStep,
  AnalyzeDocumentResponse,
  DrafterOutput,
  ExplainerOutput,
  PlannerOutput,
  ReaderOutput,
} from '../../shared/types.ts';
import { isSupportedCategory } from '../../shared/validation.ts';
import { runDrafterAgent } from './drafterAgent.ts';
import { runExplainerAgent } from './explainerAgent.ts';
import { runPlannerAgent } from './plannerAgent.ts';
import { runReaderAgent } from './readerAgent.ts';
import { runVoiceAgent, type VoiceSynthesisResult } from './voiceAgent.ts';

export type PipelineStageKey = 'reader' | 'explainer' | 'planner' | 'drafter' | 'voice';

export interface OrchestratorProgressEvent {
  type: 'stage';
  stage: PipelineStageKey;
  status: 'running' | 'completed' | 'skipped' | 'failed';
}

export interface OrchestratorDeps {
  reader: (input: { base64Data: string; mimeType: string }) => Promise<ReaderOutput>;
  explainer: (reader: ReaderOutput) => Promise<ExplainerOutput>;
  planner: (reader: ReaderOutput) => Promise<PlannerOutput>;
  drafter: (input: { reader: ReaderOutput }) => Promise<DrafterOutput>;
  voice: (ttsScriptUrdu: string) => Promise<VoiceSynthesisResult>;
}

const DEFAULT_VOICE_TIMEOUT_MS = 10_000;

const defaultDeps: OrchestratorDeps = {
  reader: runReaderAgent,
  explainer: runExplainerAgent,
  planner: runPlannerAgent,
  drafter: (input) => runDrafterAgent({ reader: input.reader }),
  voice: (ttsScriptUrdu) =>
    runVoiceAgent(ttsScriptUrdu, { maxRetries: 0, timeoutMs: DEFAULT_VOICE_TIMEOUT_MS }),
};

async function runWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function runOrchestrationPipeline(
  input: {
    base64Data: string;
    mimeType: string;
    includeAudio?: boolean;
    voiceTimeoutMs?: number;
    onProgress?: (event: OrchestratorProgressEvent) => void;
  },
  deps: OrchestratorDeps = defaultDeps
): Promise<AnalyzeDocumentResponse> {
  const trace: AgentTraceStep[] = [];
  const emit = (stage: PipelineStageKey, status: OrchestratorProgressEvent['status']) => {
    input.onProgress?.({ type: 'stage', stage, status });
  };

  // Stage 1: Agent 1 — Reader
  emit('reader', 'running');
  const t1 = Date.now();
  let reader: ReaderOutput;
  try {
    reader = await deps.reader({
      base64Data: input.base64Data,
      mimeType: input.mimeType,
    });
  } catch (err) {
    emit('reader', 'failed');
    throw err;
  }
  const d1 = Date.now() - t1;

  if (!reader.isReadable) {
    emit('reader', 'failed');
    trace.push({
      agent: 'reader',
      status: 'stopped',
      summaryUrdu: 'دستاویز دھندلی یا ناقابلِ فہم ہونے کی وجہ سے کارروائی روک دی گئی۔',
      summaryEnglish: 'Stopped because the document image was blurry or unreadable.',
      durationMs: d1,
    });
    return {
      ok: false,
      reasonCode: 'UNREADABLE_BLURRY',
      messageUrdu:
        reader.blurOrReadabilityIssueUrdu ||
        'یہ تصویر یا دستاویز دھندلی ہے یا کٹی ہوئی ہے۔ براہ کرم روشن روشنی میں صاف تصویر دوبارہ اپ لوڈ کریں۔',
      messageEnglish:
        reader.blurOrReadabilityIssue ||
        'This document image is too blurry or cropped to read reliably. Please upload a clearer photo in good lighting.',
      reader,
      trace,
    };
  }

  if (!isSupportedCategory(reader.category)) {
    emit('reader', 'failed');
    trace.push({
      agent: 'reader',
      status: 'stopped',
      summaryUrdu: 'یہ دستاویز فی الحال معاونت یافتہ چار اقسام میں شامل نہیں ہے۔',
      summaryEnglish: 'Stopped because this document is outside the 4 supported categories.',
      durationMs: d1,
    });
    return {
      ok: false,
      reasonCode: 'UNSUPPORTED_CATEGORY',
      messageUrdu:
        reader.unsupportedReasonUrdu ||
        'معذرت، سمجھ فی الحال صرف ٹریفک چالان، بینک نوٹس، اسکول فیس نوٹس، اور سرکاری یا ٹیکس نوٹس سمجھ سکتا ہے۔',
      messageEnglish:
        reader.unsupportedReason ||
        'Sorry, Samajh currently supports only Traffic Challans, Bank Notices, School Fee Notices, and Government/Tax Notices.',
      reader,
      trace,
    };
  }

  emit('reader', 'completed');
  trace.push({
    agent: 'reader',
    status: 'completed',
    summaryUrdu: 'دستاویز کی قسم، ادارہ، رقوم، تاریخیں اور ثبوت محفوظ کیے گئے۔',
    summaryEnglish: 'Identified category, issuer, amounts, dates, and document evidence.',
    durationMs: d1,
  });

  // Stages 2, 3, and conditional 4 run sequentially (bounded concurrency = 1) to protect upstream capacity.
  const needsDraft = reader.replyRequired.required;

  // Stage 2: Explainer
  emit('explainer', 'running');
  const t2 = Date.now();
  let explainer: ExplainerOutput;
  try {
    explainer = await deps.explainer(reader);
    emit('explainer', 'completed');
  } catch (err) {
    emit('explainer', 'failed');
    throw err;
  }
  const d2 = Date.now() - t2;

  trace.push({
    agent: 'explainer',
    status: 'completed',
    summaryUrdu: 'دستاویز کی سادہ اور واضح اردو وضاحت تیار کی گئی۔',
    summaryEnglish: 'Generated plain Urdu and English explanations grounded in extracted fields.',
    durationMs: d2,
  });

  // Stage 3: Planner
  emit('planner', 'running');
  const t3 = Date.now();
  let planner: PlannerOutput;
  try {
    planner = await deps.planner(reader);
    emit('planner', 'completed');
  } catch (err) {
    emit('planner', 'failed');
    throw err;
  }
  const d3 = Date.now() - t3;

  trace.push({
    agent: 'planner',
    status: 'completed',
    summaryUrdu: 'ضروری اقدامات کی فہرست اور یاددہانی کی تجاویز تیار کی گئیں۔',
    summaryEnglish: 'Built action checklist and extracted deadline reminder proposals.',
    durationMs: d3,
  });

  // Stage 4: Conditional Drafter
  let drafter: DrafterOutput | null = null;
  let d4 = 0;
  if (needsDraft) {
    emit('drafter', 'running');
    const t4 = Date.now();
    try {
      drafter = await deps.drafter({ reader });
      emit('drafter', 'completed');
    } catch (err) {
      emit('drafter', 'failed');
      throw err;
    }
    d4 = Date.now() - t4;

    trace.push({
      agent: 'drafter',
      status: 'completed',
      summaryUrdu: 'جواب درکار ہونے پر شائستہ اردو جوابی خط کا مسودہ تیار کیا گیا۔',
      summaryEnglish: 'Prepared an editable Urdu reply draft because a response is required.',
      durationMs: d4,
    });
  } else {
    emit('drafter', 'skipped');
    trace.push({
      agent: 'drafter',
      status: 'skipped',
      summaryUrdu: 'دستاویز میں تحریری جواب طلب نہیں کیا گیا، اس لیے مسودہ نہیں بنایا گیا۔',
      summaryEnglish: 'Skipped reply draft because the document does not require a written response.',
      durationMs: 0,
    });
  }

  // Stage 5: Agent 5 — Voice (Strictly bounded so TTS latency never stalls the workflow)
  let audioBase64Wav: string | null = null;
  let audioError: string | null = null;
  const voiceTimeoutMs = input.voiceTimeoutMs ?? DEFAULT_VOICE_TIMEOUT_MS;

  if (input.includeAudio !== false) {
    emit('voice', 'running');
    const t5 = Date.now();
    try {
      const voiceRes = await runWithTimeout(
        deps.voice(explainer.ttsScriptUrdu),
        voiceTimeoutMs,
        'Urdu voice generation timed out during initial processing. You can generate it on demand.'
      );
      audioBase64Wav = voiceRes.audioBase64Wav;
      emit('voice', 'completed');
      trace.push({
        agent: 'voice',
        status: 'completed',
        summaryUrdu: 'اردو وضاحت کی آواز تیار کر لی گئی۔',
        summaryEnglish: 'Generated spoken Urdu audio from the verified explanation.',
        durationMs: Date.now() - t5,
      });
    } catch (err) {
      audioError = err instanceof Error ? err.message : 'Voice generation failed.';
      emit('voice', 'failed');
      trace.push({
        agent: 'voice',
        status: 'failed',
        summaryUrdu: 'آواز تیار کرنے میں تاخیر یا عارضی مسئلہ پیش آیا، تحریری وضاحت تیار ہے۔',
        summaryEnglish: 'Urdu voice generation timed out or failed; written explanation is ready.',
        durationMs: Date.now() - t5,
      });
    }
  } else {
    emit('voice', 'skipped');
    trace.push({
      agent: 'voice',
      status: 'skipped',
      summaryUrdu: 'آواز کی تیاری موخر کی گئی۔',
      summaryEnglish: 'Voice generation skipped on request.',
      durationMs: 0,
    });
  }

  return {
    ok: true,
    reader,
    explainer,
    planner,
    drafter,
    audioBase64Wav,
    audioError,
    trace,
  };
}
