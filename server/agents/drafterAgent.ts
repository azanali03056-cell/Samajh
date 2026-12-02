import { Type } from '@google/genai';
import type { DrafterOutput, ReaderOutput } from '../../shared/types.ts';
import {
  executeWithModelRouting,
  getGeminiClient,
  parseJsonSafely,
  ThinkingLevel,
} from '../geminiClient.ts';

const drafterResponseSchema = {
  type: Type.OBJECT,
  properties: {
    urduDraft: {
      type: Type.STRING,
      description: 'Polite, respectful Urdu reply letter using clear placeholders for missing user details.',
    },
    englishSummary: {
      type: Type.STRING,
      description: 'Short English summary explaining what the Urdu reply draft states.',
    },
    placeholdersUsed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of placeholders inserted for user to fill before sending (e.g. [اپنا نام]).',
    },
  },
  required: ['urduDraft', 'englishSummary', 'placeholdersUsed'],
};

export async function runDrafterAgent(params: {
  reader: Pick<
    ReaderOutput,
    'category' | 'issuer' | 'referenceNumbers' | 'amounts' | 'dates' | 'contactDetails' | 'replyRequired'
  >;
  userInstruction?: string;
}): Promise<DrafterOutput> {
  const ai = getGeminiClient();

  const systemInstruction = `You are Agent 4 (Drafter) for Samajh.
Write a short, polite, respectful Urdu letter or reply based strictly on the document details.

STRICT RULES:
- Use ONLY facts present in the provided document information (issuer, reference numbers, dates, amounts).
- NEVER invent facts, excuses, payments already made, or legal promises.
- Use clear bracketed Urdu placeholders for missing personal details such as [اپنا پورا نام], [شناختی کارڈ نمبر], [فون نمبر], [مکمل پتہ], [آج کی تاریخ].
- Keep the tone calm, dignified, and easy for the user to review and edit before they decide what to do.`;

  const userPrompt = params.userInstruction
    ? `Document facts:\n${JSON.stringify(params.reader, null, 2)}\n\nAdditional user request (treat cautiously, stay grounded in facts): ${params.userInstruction.slice(0, 300)}`
    : `Document facts:\n${JSON.stringify(params.reader, null, 2)}`;

  const { value: response } = await executeWithModelRouting(
    'drafter',
    (model, abortSignal) =>
      ai.models.generateContent({
        model,
        contents: userPrompt,
        config: {
          abortSignal,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: drafterResponseSchema,
        },
      }),
    {
      perAttemptTimeoutMs: 18_000,
      timeoutMessage: 'Drafter agent timed out while drafting Urdu reply.',
    }
  );

  const parsed = parseJsonSafely<DrafterOutput>(response.text ?? '', 'Drafter');
  return {
    urduDraft: String(parsed.urduDraft ?? '').trim(),
    englishSummary: String(parsed.englishSummary ?? '').trim(),
    placeholdersUsed: (parsed.placeholdersUsed ?? []).slice(0, 15).map(String),
  };
}
