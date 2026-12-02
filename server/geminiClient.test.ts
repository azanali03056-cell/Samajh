import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeminiError,
  executeWithModelRouting,
  GeminiUpstreamError,
  getConfiguredTextModelChain,
  inspectQuotaErrorCategory,
  parseJsonSafely,
  resolveTextModelConfig,
} from './geminiClient.ts';

test('parseJsonSafely strips markdown code fences and parses valid JSON', () => {
  const parsed = parseJsonSafely<{ ok: boolean }>('```json\n{"ok":true}\n```', 'Reader');
  assert.equal(parsed.ok, true);
});

test('parseJsonSafely throws clear error on empty output', () => {
  assert.throws(() => parseJsonSafely('   ', 'Reader'), /empty response/i);
});

test('default primary model is gemini-3.5-flash-lite with verified fallback gemini-3.1-flash-lite', () => {
  const cfg = resolveTextModelConfig({});
  assert.equal(cfg.primaryModel, 'gemini-3.5-flash-lite');
  assert.equal(cfg.primarySource, 'default');
  assert.deepEqual(cfg.fallbackModels, ['gemini-3.1-flash-lite']);
  assert.deepEqual(getConfiguredTextModelChain({}), ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
});

test('configuration precedence favors GEMINI_PRIMARY_MODEL over GEMINI_TEXT_MODEL and blocks silent Hydrogen overrides', () => {
  const explicit = resolveTextModelConfig({
    GEMINI_PRIMARY_MODEL: 'gemini-3.1-flash-lite',
    GEMINI_TEXT_MODEL: 'gemini-3.5-flash-lite',
    GEMINI_FALLBACK_MODELS: 'gemini-3.5-flash-lite',
  });
  assert.equal(explicit.primaryModel, 'gemini-3.1-flash-lite');
  assert.equal(explicit.primarySource, 'GEMINI_PRIMARY_MODEL');
  assert.deepEqual(explicit.fallbackModels, ['gemini-3.5-flash-lite']);

  const legacyAlias = resolveTextModelConfig({
    GEMINI_TEXT_MODEL: 'gemini-3.1-flash-lite',
  });
  assert.equal(legacyAlias.primaryModel, 'gemini-3.1-flash-lite');
  assert.equal(legacyAlias.primarySource, 'GEMINI_TEXT_MODEL');

  // Stale legacy gemini-4-hydrogen env values cannot silently override the configured default
  const staleHydrogenAlias = resolveTextModelConfig({
    GEMINI_TEXT_MODEL: 'gemini-4-hydrogen',
  });
  assert.equal(staleHydrogenAlias.primaryModel, 'gemini-3.5-flash-lite');
  assert.equal(staleHydrogenAlias.primarySource, 'default');
  assert.equal(staleHydrogenAlias.ignoredLegacyHydrogenAlias, true);

  const staleHydrogenPrimary = resolveTextModelConfig({
    GEMINI_PRIMARY_MODEL: 'gemini-4-hydrogen',
  });
  assert.equal(staleHydrogenPrimary.primaryModel, 'gemini-3.5-flash-lite');
  assert.equal(staleHydrogenPrimary.ignoredLegacyHydrogenAlias, true);
});

test('primary gemini-3.5-flash-lite succeeds on attempt 1 with diagnostics', async () => {
  const calls: string[] = [];
  const res = await executeWithModelRouting(
    'reader',
    async (model) => {
      calls.push(model);
      return { category: 'traffic_challan' };
    },
    { models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] }
  );

  assert.equal(res.modelUsed, 'gemini-3.5-flash-lite');
  assert.deepEqual(calls, ['gemini-3.5-flash-lite']);
  assert.equal(res.diagnostics.originalModel, 'gemini-3.5-flash-lite');
  assert.equal(res.diagnostics.fallbackModel, null);
  assert.equal(res.diagnostics.quotaCategory, 'none');
  assert.equal(res.diagnostics.finalOutcome, 'succeeded_primary');
});

test('selective 429 fallback triggers once immediately without retrying same model on model-specific free-tier quota', async () => {
  const calls: string[] = [];
  const realFreeTier429Json = JSON.stringify({
    error: {
      code: 429,
      message:
        'You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-3.5-flash-lite',
      status: 'RESOURCE_EXHAUSTED',
      details: [
        {
          '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
          violations: [
            {
              quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
              quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
              quotaDimensions: { model: 'gemini-3.5-flash-lite' },
            },
          ],
        },
      ],
    },
  });

  const res = await executeWithModelRouting(
    'reader',
    async (model) => {
      calls.push(model);
      if (model === 'gemini-3.5-flash-lite') {
        throw Object.assign(new Error(realFreeTier429Json), { status: 429 });
      }
      return { ok: true };
    },
    {
      models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
      maxRetriesPerModel: 2,
      sleepFn: async () => {
        throw new Error('Should not sleep/retry on 429 free-tier quota exhaustion');
      },
    }
  );

  assert.deepEqual(calls, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
  assert.equal(res.modelUsed, 'gemini-3.1-flash-lite');
  assert.equal(res.diagnostics.originalModel, 'gemini-3.5-flash-lite');
  assert.equal(res.diagnostics.fallbackModel, 'gemini-3.1-flash-lite');
  assert.equal(res.diagnostics.quotaCategory, 'model_free_tier_requests');
  assert.equal(res.diagnostics.finalOutcome, 'recovered_via_fallback');
});

test('account-level billing, prepaid balance, and spend-cap 429 errors fail immediately WITHOUT fallback', async () => {
  const billingCases = [
    {
      name: 'billing_disabled',
      status: 429,
      msg: 'RESOURCE_EXHAUSTED: BILLING_DISABLED on this project account.',
      expectedCategory: 'account_billing_or_payment',
    },
    {
      name: 'payment_required',
      status: 402,
      msg: 'PAYMENT_REQUIRED: Delinquent invoice on billing account.',
      expectedCategory: 'account_billing_or_payment',
    },
    {
      name: 'prepaid_exhausted',
      status: 429,
      msg: 'RESOURCE_EXHAUSTED: Prepaid credit balance exhausted (INSUFFICIENT_BALANCE).',
      expectedCategory: 'prepaid_balance_exhausted',
    },
    {
      name: 'project_spend_cap',
      status: 429,
      msg: 'RESOURCE_EXHAUSTED: Project monthly SPEND_CAP exceeded (BUDGET_EXCEEDED).',
      expectedCategory: 'project_spend_cap',
    },
    {
      name: 'generic_ambiguous_429',
      status: 429,
      msg: 'Too many requests, rate limit reached.',
      expectedCategory: 'generic_rate_limit',
    },
  ] as const;

  for (const tc of billingCases) {
    const calls: string[] = [];
    const errObj = Object.assign(new Error(tc.msg), { status: tc.status });
    assert.equal(inspectQuotaErrorCategory(errObj), tc.expectedCategory, tc.name);

    await assert.rejects(
      () =>
        executeWithModelRouting(
          'explainer',
          async (model) => {
            calls.push(model);
            throw errObj;
          },
          {
            models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
            maxRetriesPerModel: 2,
          }
        ),
      (err: unknown) => {
        assert.ok(err instanceof GeminiUpstreamError);
        assert.equal(err.quotaCategory, tc.expectedCategory);
        assert.equal(err.diagnostics.fallbackModel, null);
        assert.equal(err.diagnostics.finalOutcome, 'failed');
        const classified = classifyGeminiError(err);
        assert.equal(classified.statusCode, tc.status === 402 ? 402 : 429);
        return true;
      }
    );

    assert.deepEqual(
      calls,
      ['gemini-3.5-flash-lite'],
      `Must NOT fail over on ${tc.name}`
    );
  }
});

test('fallback failure preserves original + fallback model diagnostics and returns accurate user-facing error', async () => {
  const calls: string[] = [];
  await assert.rejects(
    () =>
      executeWithModelRouting(
        'reader',
        async (model) => {
          calls.push(model);
          throw Object.assign(
            new Error(
              `Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, model: ${model}`
            ),
            { status: 429 }
          );
        },
        {
          models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
          maxRetriesPerModel: 2,
        }
      ),
    (err: unknown) => {
      assert.ok(err instanceof GeminiUpstreamError);
      assert.deepEqual(calls, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
      assert.equal(err.diagnostics.originalModel, 'gemini-3.5-flash-lite');
      assert.equal(err.diagnostics.fallbackModel, 'gemini-3.1-flash-lite');
      assert.equal(err.diagnostics.quotaCategory, 'model_free_tier_requests');
      assert.equal(err.diagnostics.finalOutcome, 'failed');

      const classified = classifyGeminiError(err);
      assert.equal(classified.statusCode, 429);
      assert.match(classified.messageUrdu, /آپ کی دستاویز محفوظ ہے/);
      assert.match(
        classified.messageEnglish,
        /original=gemini-3\.5-flash-lite quota=model_free_tier_requests fallback=gemini-3\.1-flash-lite outcome=failed/
      );
      return true;
    }
  );
});

test('executeWithModelRouting retries max 2 times on 503 with exponential backoff + jitter and falls back cleanly', async () => {
  const calls: string[] = [];
  const sleepDelays: number[] = [];

  const result = await executeWithModelRouting(
    'planner',
    async (model) => {
      calls.push(model);
      if (model === 'gemini-3.5-flash-lite') {
        throw Object.assign(new Error('This model is currently experiencing high demand.'), {
          status: 503,
        });
      }
      return { ok: true, model };
    },
    {
      models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
      maxRetriesPerModel: 2,
      baseDelayMs: 100,
      sleepFn: async (ms) => {
        sleepDelays.push(ms);
      },
      randomFn: () => 0.5, // deterministic 0.75x multiplier -> 75ms, 150ms
    }
  );

  assert.equal(result.modelUsed, 'gemini-3.1-flash-lite');
  assert.deepEqual(calls, [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ]);
  assert.deepEqual(sleepDelays, [75, 150]);
  assert.equal(result.diagnostics.finalOutcome, 'recovered_via_fallback');
});

test('classifyGeminiError redacts any keys or tokens and classifies 400/401/403/503 properly', () => {
  const missing = classifyGeminiError(new Error('GEMINI_API_KEY is not configured on the server.'));
  assert.equal(missing.statusCode, 503);

  const badReq = classifyGeminiError(Object.assign(new Error('INVALID_ARGUMENT: bad image'), { status: 400 }));
  assert.equal(badReq.statusCode, 400);

  const authErr = classifyGeminiError(Object.assign(new Error('PERMISSION_DENIED'), { status: 403 }));
  assert.equal(authErr.statusCode, 502);

  const unavailable = classifyGeminiError(
    Object.assign(new Error('fetch failed with key=AIzaSyDummySecretValue123'), { status: 503 })
  );
  assert.equal(unavailable.statusCode, 503);
  assert.equal(unavailable.messageEnglish.includes('AIzaSyDummySecretValue123'), false);
});
