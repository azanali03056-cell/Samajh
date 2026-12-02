import { Type } from '@google/genai';
import type { PlannerOutput, ReaderOutput } from '../../shared/types.ts';
import { isValidIsoDate, normalizeConfidence } from '../../shared/validation.ts';
import {
  executeWithModelRouting,
  getGeminiClient,
  parseJsonSafely,
  ThinkingLevel,
} from '../geminiClient.ts';

const plannerResponseSchema = {
  type: Type.OBJECT,
  properties: {
    explicitSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          titleUrdu: { type: Type.STRING },
          titleEnglish: { type: Type.STRING },
          evidence: { type: Type.STRING },
        },
        required: ['titleUrdu', 'titleEnglish', 'evidence'],
      },
    },
    suggestedSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          titleUrdu: { type: Type.STRING },
          titleEnglish: { type: Type.STRING },
        },
        required: ['titleUrdu', 'titleEnglish'],
      },
    },
    itemsToBring: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          labelUrdu: { type: Type.STRING },
          labelEnglish: { type: Type.STRING },
          evidence: { type: Type.STRING },
        },
        required: ['labelUrdu', 'labelEnglish', 'evidence'],
      },
    },
    proposedReminders: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          shouldSuggest: { type: Type.BOOLEAN },
          titleUrdu: { type: Type.STRING },
          titleEnglish: { type: Type.STRING },
          dueDateIso: { type: Type.STRING, nullable: true },
          rawDateText: { type: Type.STRING, nullable: true },
          amountPkr: { type: Type.NUMBER, nullable: true },
          confidence: { type: Type.STRING, enum: ['high', 'medium', 'low', 'missing'] },
        },
        required: ['shouldSuggest', 'titleUrdu', 'titleEnglish', 'confidence'],
      },
    },
  },
  required: ['explicitSteps', 'suggestedSteps', 'itemsToBring', 'proposedReminders'],
};

export async function runPlannerAgent(reader: ReaderOutput): Promise<PlannerOutput> {
  const ai = getGeminiClient();

  const systemInstruction = `You are Agent 3 (Planner) for Samajh.
Create a short, practical checklist in simple Urdu and English from the validated Reader JSON.

STRICT RULES:
1. Separate EXPLICIT document instructions (explicitSteps, with exact evidence from the document) from helpful practical tips (suggestedSteps, e.g. keeping a copy of the receipt or calling before visiting).
2. NEVER invent official government/bank procedures, fees, websites, or forms not present in the Reader JSON.
3. Include itemsToBring ONLY when explicitly stated in the document.
4. For proposedReminders: propose a reminder for each extracted deadline or payment date from reader.dates where isDeadline is true (or clearly a due date). Keep dueDateIso as YYYY-MM-DD ONLY when reader.dates provided a valid unambiguous ISO date; otherwise null.`;

  const { value: response } = await executeWithModelRouting(
    'planner',
    (model, abortSignal) =>
      ai.models.generateContent({
        model,
        contents: `Validated Reader JSON:\n${JSON.stringify(reader, null, 2)}`,
        config: {
          abortSignal,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: plannerResponseSchema,
        },
      }),
    {
      perAttemptTimeoutMs: 18_000,
      timeoutMessage: 'Planner agent timed out while creating checklist.',
    }
  );

  const parsed = parseJsonSafely<{
    explicitSteps?: Array<{ titleUrdu: string; titleEnglish: string; evidence: string }>;
    suggestedSteps?: Array<{ titleUrdu: string; titleEnglish: string }>;
    itemsToBring?: Array<{ labelUrdu: string; labelEnglish: string; evidence: string }>;
    proposedReminders?: Array<{
      shouldSuggest: boolean;
      titleUrdu: string;
      titleEnglish: string;
      dueDateIso?: string | null;
      rawDateText?: string | null;
      amountPkr?: number | null;
      confidence?: string;
    }>;
  }>(response.text ?? '', 'Planner');

  return {
    explicitSteps: (parsed.explicitSteps ?? []).slice(0, 15).map((s, idx) => ({
      id: `exp_${idx + 1}`,
      titleUrdu: String(s.titleUrdu ?? '').trim(),
      titleEnglish: String(s.titleEnglish ?? '').trim(),
      sourceType: 'explicit',
      evidence: s.evidence ? String(s.evidence) : null,
      completed: false,
    })),
    suggestedSteps: (parsed.suggestedSteps ?? []).slice(0, 10).map((s, idx) => ({
      id: `sug_${idx + 1}`,
      titleUrdu: String(s.titleUrdu ?? '').trim(),
      titleEnglish: String(s.titleEnglish ?? '').trim(),
      sourceType: 'suggested',
      evidence: null,
      completed: false,
    })),
    itemsToBring: (parsed.itemsToBring ?? []).slice(0, 15).map((item) => ({
      labelUrdu: String(item.labelUrdu ?? '').trim(),
      labelEnglish: String(item.labelEnglish ?? '').trim(),
      evidence: String(item.evidence ?? ''),
    })),
    proposedReminders: (parsed.proposedReminders ?? [])
      .filter((r) => r.shouldSuggest)
      .slice(0, 5)
      .map((r) => ({
        shouldSuggest: true,
        titleUrdu: String(r.titleUrdu ?? '').trim(),
        titleEnglish: String(r.titleEnglish ?? '').trim(),
        dueDateIso: isValidIsoDate(r.dueDateIso) ? r.dueDateIso : null,
        rawDateText: r.rawDateText ? String(r.rawDateText) : null,
        amountPkr: typeof r.amountPkr === 'number' && Number.isFinite(r.amountPkr) ? r.amountPkr : null,
        confidence: normalizeConfidence(r.confidence),
      })),
  };
}
