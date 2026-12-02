import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  DrafterOutput,
  ExplainerOutput,
  PlannerOutput,
  ReaderOutput,
} from '../../shared/types.ts';
import { runOrchestrationPipeline, type OrchestratorDeps } from './orchestrator.ts';

function baseReader(overrides: Partial<ReaderOutput> = {}): ReaderOutput {
  return {
    isReadable: true,
    blurOrReadabilityIssue: null,
    blurOrReadabilityIssueUrdu: null,
    category: 'traffic_challan',
    unsupportedReason: null,
    unsupportedReasonUrdu: null,
    issuer: { value: 'Islamabad Traffic Police', confidence: 'high', evidence: 'ITP', boundingBox: { ymin: 20, xmin: 50, ymax: 80, xmax: 500 } },
    referenceNumbers: [{ label: 'Challan No', value: 'ITP-99812', confidence: 'high', evidence: 'Challan No: ITP-99812', boundingBox: null }],
    amounts: [{ label: 'Fine', amount: 1500, currency: 'PKR', rawText: 'Rs. 1,500', confidence: 'high', evidence: 'Rs. 1,500', boundingBox: null }],
    dates: [{ label: 'Due Date', isoDate: '2026-12-20', rawText: '20 Dec 2026', isDeadline: true, confidence: 'high', evidence: '20 Dec 2026', boundingBox: null }],
    requiredActions: [{ action: 'Pay fine at bank', evidence: 'Pay at designated bank', confidence: 'high', boundingBox: null }],
    itemsToBring: [],
    contactDetails: { officeName: 'ITP Headquarters', phone: '1915', address: 'Sector F-8', evidence: 'ITP Helpline 1915', confidence: 'high', boundingBox: null },
    replyRequired: { required: false, reason: 'Payment notice only', evidence: null },
    missingOrUnclearFields: [],
    consequencesStated: [],
    ...overrides,
  };
}

const mockExplainer: ExplainerOutput = {
  urduHeadline: 'یہ اسلام آباد ٹریفک پولیس کا چالان ہے۔',
  urduExplanation: 'آپ پر 1500 روپے کا جرمانہ عائد کیا گیا ہے جو 20 دسمبر 2026 تک جمع کرانا ہے۔',
  englishHeadline: 'Traffic challan from Islamabad Traffic Police.',
  englishExplanation: 'A fine of PKR 1,500 is due by 20 December 2026.',
  uncertaintyNoteUrdu: null,
  uncertaintyNoteEnglish: null,
  ttsScriptUrdu: 'یہ اسلام آباد ٹریفک پولیس کا چالان ہے۔ پندرہ سو روپے بیس دسمبر تک ادا کریں۔',
};

const mockPlanner: PlannerOutput = {
  explicitSteps: [
    { id: 'exp_1', titleUrdu: '1500 روپے بینک میں جمع کرائیں', titleEnglish: 'Pay PKR 1,500 at bank', sourceType: 'explicit', evidence: 'Pay at designated bank' },
  ],
  suggestedSteps: [
    { id: 'sug_1', titleUrdu: 'رسید سنبھال کر رکھیں', titleEnglish: 'Keep payment receipt safe', sourceType: 'suggested', evidence: null },
  ],
  itemsToBring: [],
  proposedReminders: [
    { shouldSuggest: true, titleUrdu: 'چالان جمع کرانے کی آخری تاریخ', titleEnglish: 'Traffic challan deadline', dueDateIso: '2026-12-20', rawDateText: '20 Dec 2026', amountPkr: 1500, confidence: 'high' },
  ],
};

const mockDrafter: DrafterOutput = {
  urduDraft: 'بخدمت جناب منیجر صاحب...',
  englishSummary: 'Polite response to bank notice.',
  placeholdersUsed: ['[اپنا نام]'],
};

test('orchestrator stops immediately when document is blurry/unreadable', async () => {
  let explainerCalled = false;
  const deps: OrchestratorDeps = {
    reader: async () => baseReader({ isReadable: false, blurOrReadabilityIssueUrdu: 'تصویر دھندلی ہے۔' }),
    explainer: async () => {
      explainerCalled = true;
      return mockExplainer;
    },
    planner: async () => mockPlanner,
    drafter: async () => mockDrafter,
    voice: async () => ({ audioBase64Wav: 'UklGRg==', mimeType: 'audio/wav' }),
  };

  const result = await runOrchestrationPipeline({ base64Data: 'AAAA', mimeType: 'image/png' }, deps);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reasonCode, 'UNREADABLE_BLURRY');
    assert.equal(result.trace.length, 1);
    assert.equal(result.trace[0].status, 'stopped');
  }
  assert.equal(explainerCalled, false);
});

test('orchestrator stops immediately on unsupported document category', async () => {
  let plannerCalled = false;
  const deps: OrchestratorDeps = {
    reader: async () => baseReader({ category: 'unsupported', unsupportedReasonUrdu: 'یہ دستاویز معاونت یافتہ نہیں ہے۔' }),
    explainer: async () => mockExplainer,
    planner: async () => {
      plannerCalled = true;
      return mockPlanner;
    },
    drafter: async () => mockDrafter,
    voice: async () => ({ audioBase64Wav: 'UklGRg==', mimeType: 'audio/wav' }),
  };

  const result = await runOrchestrationPipeline({ base64Data: 'AAAA', mimeType: 'image/png' }, deps);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reasonCode, 'UNSUPPORTED_CATEGORY');
    assert.equal(result.trace.length, 1);
  }
  assert.equal(plannerCalled, false);
});

test('orchestrator skips Drafter when replyRequired is false and executes Voice', async () => {
  let drafterCalled = false;
  const deps: OrchestratorDeps = {
    reader: async () => baseReader({ replyRequired: { required: false, reason: 'Pay only', evidence: null } }),
    explainer: async () => mockExplainer,
    planner: async () => mockPlanner,
    drafter: async () => {
      drafterCalled = true;
      return mockDrafter;
    },
    voice: async () => ({ audioBase64Wav: 'UklGRg==', mimeType: 'audio/wav' }),
  };

  const result = await runOrchestrationPipeline({ base64Data: 'AAAA', mimeType: 'image/png' }, deps);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(drafterCalled, false);
    assert.equal(result.drafter, null);
    assert.equal(result.audioBase64Wav, 'UklGRg==');
    assert.equal(result.trace.find((t) => t.agent === 'drafter')?.status, 'skipped');
    assert.equal(result.trace.find((t) => t.agent === 'voice')?.status, 'completed');
  }
});

test('orchestrator runs Drafter when replyRequired is true and degrades gracefully if Voice fails', async () => {
  const deps: OrchestratorDeps = {
    reader: async () =>
      baseReader({
        category: 'bank_notice',
        replyRequired: { required: true, reason: 'Submit clarification within 7 days', evidence: 'Reply within 7 days' },
      }),
    explainer: async () => mockExplainer,
    planner: async () => mockPlanner,
    drafter: async () => mockDrafter,
    voice: async () => {
      throw new Error('TTS unavailable');
    },
  };

  const result = await runOrchestrationPipeline({ base64Data: 'AAAA', mimeType: 'image/png' }, deps);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.ok(result.drafter);
    assert.equal(result.audioBase64Wav, null);
    assert.equal(result.audioError, 'TTS unavailable');
    assert.equal(result.trace.find((t) => t.agent === 'drafter')?.status, 'completed');
    assert.equal(result.trace.find((t) => t.agent === 'voice')?.status, 'failed');
  }
});

test('orchestrator executes Reader, Explainer, Planner, and Drafter sequentially (concurrency = 1) and emits progress events', async () => {
  let active = 0;
  let maxActive = 0;
  const order: string[] = [];
  const events: string[] = [];

  const track = async <T>(name: string, val: T): Promise<T> => {
    active++;
    maxActive = Math.max(maxActive, active);
    order.push(name);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    return val;
  };

  const deps: OrchestratorDeps = {
    reader: () =>
      track(
        'reader',
        baseReader({
          category: 'bank_notice',
          replyRequired: { required: true, reason: 'Submit clarification', evidence: 'Reply soon' },
        })
      ),
    explainer: () => track('explainer', mockExplainer),
    planner: () => track('planner', mockPlanner),
    drafter: () => track('drafter', mockDrafter),
    voice: () => track('voice', { audioBase64Wav: 'UklGRg==', mimeType: 'audio/wav' as const }),
  };

  const result = await runOrchestrationPipeline(
    {
      base64Data: 'AAAA',
      mimeType: 'image/png',
      onProgress: (ev) => events.push(`${ev.stage}:${ev.status}`),
    },
    deps
  );

  assert.equal(result.ok, true);
  assert.equal(maxActive, 1, 'Expected bounded concurrency of 1 across pipeline stages');
  assert.deepEqual(order, ['reader', 'explainer', 'planner', 'drafter', 'voice']);
  assert.ok(events.includes('reader:completed'));
  assert.ok(events.includes('explainer:completed'));
  assert.ok(events.includes('planner:completed'));
  assert.ok(events.includes('drafter:completed'));
  assert.ok(events.includes('voice:completed'));
});

test('orchestrator aborts without partial result or downstream calls when Planner fails', async () => {
  let drafterCalled = false;
  const events: string[] = [];

  const deps: OrchestratorDeps = {
    reader: async () =>
      baseReader({
        category: 'bank_notice',
        replyRequired: { required: true, reason: 'Submit clarification', evidence: 'Reply soon' },
      }),
    explainer: async () => mockExplainer,
    planner: async () => {
      throw new Error('Upstream 503');
    },
    drafter: async () => {
      drafterCalled = true;
      return mockDrafter;
    },
    voice: async () => ({ audioBase64Wav: 'UklGRg==', mimeType: 'audio/wav' }),
  };

  await assert.rejects(
    () =>
      runOrchestrationPipeline(
        {
          base64Data: 'AAAA',
          mimeType: 'image/png',
          onProgress: (ev) => events.push(`${ev.stage}:${ev.status}`),
        },
        deps
      ),
    /Upstream 503/
  );

  assert.equal(drafterCalled, false);
  assert.ok(events.includes('explainer:completed'));
  assert.ok(events.includes('planner:failed'));
  assert.equal(events.includes('drafter:running'), false);
});

test('orchestrator never hangs when Voice stalls past voiceTimeoutMs', async () => {
  const deps: OrchestratorDeps = {
    reader: async () => baseReader(),
    explainer: async () => mockExplainer,
    planner: async () => mockPlanner,
    drafter: async () => mockDrafter,
    voice: () =>
      new Promise(() => {
        // Intentionally never resolves to simulate upstream TTS hang
      }),
  };

  const t0 = Date.now();
  const result = await runOrchestrationPipeline(
    { base64Data: 'AAAA', mimeType: 'image/png', voiceTimeoutMs: 40 },
    deps
  );
  const elapsed = Date.now() - t0;

  assert.equal(result.ok, true);
  assert.ok(elapsed < 500, `Expected quick timeout recovery, took ${elapsed}ms`);
  if (result.ok) {
    assert.equal(result.audioBase64Wav, null);
    assert.match(result.audioError ?? '', /timed out/i);
    assert.equal(result.trace.find((t) => t.agent === 'voice')?.status, 'failed');
    assert.equal(result.explainer.urduHeadline, mockExplainer.urduHeadline);
  }
});
