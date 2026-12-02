import { Type } from '@google/genai';
import type { ExplainerOutput, ReaderOutput } from '../../shared/types.ts';
import {
  hasUncertainty,
  MANDATORY_UNCERTAINTY_ENGLISH,
  MANDATORY_UNCERTAINTY_URDU,
} from '../../shared/validation.ts';
import {
  executeWithModelRouting,
  getGeminiClient,
  parseJsonSafely,
  ThinkingLevel,
} from '../geminiClient.ts';

const explainerResponseSchema = {
  type: Type.OBJECT,
  properties: {
    urduHeadline: {
      type: Type.STRING,
      description: 'One short, plain Urdu sentence summarizing what this document is.',
    },
    urduExplanation: {
      type: Type.STRING,
      description:
        'Simple, warm, everyday Urdu explanation in short paragraphs for elderly or low-digital-literacy Pakistani readers.',
    },
    englishHeadline: {
      type: Type.STRING,
      description: 'Matching clear one-sentence English headline.',
    },
    englishExplanation: {
      type: Type.STRING,
      description: 'Matching clear, calm English explanation grounded only in extracted data.',
    },
    ttsScriptUrdu: {
      type: Type.STRING,
      description:
        'Natural spoken Urdu script reading out urduExplanation clearly, writing amounts and dates in natural Urdu phrasing so speech synthesis reads them accurately.',
    },
  },
  required: [
    'urduHeadline',
    'urduExplanation',
    'englishHeadline',
    'englishExplanation',
    'ttsScriptUrdu',
  ],
};

export async function runExplainerAgent(reader: ReaderOutput): Promise<ExplainerOutput> {
  const ai = getGeminiClient();
  const uncertain = hasUncertainty(reader);

  const systemInstruction = `You are Agent 2 (Explainer) for Samajh.
Transform the validated Reader JSON into calm, respectful, everyday Urdu (and matching English) that an elderly Pakistani citizen can understand easily.

STRICT GROUNDING RULES:
- Rely EXCLUSIVELY on the provided Reader JSON.
- NEVER invent fees, penalties, office procedures, websites, or legal consequences not present in the Reader JSON.
- Highlight extracted amounts (in PKR/Rs.) and deadlines clearly.
- Mention consequences ONLY if listed in consequencesStated.
- If any fields are in missingOrUnclearFields or have low/missing confidence, explicitly tell the user what is unclear or missing, and include this exact sentence in Urdu:
  "${MANDATORY_UNCERTAINTY_URDU}"
- For ttsScriptUrdu, write a natural spoken Urdu version of the exact same explanation (not a fabricated summary), phrasing numbers and dates cleanly so an Urdu voice reads them naturally.`;

  const { value: response } = await executeWithModelRouting(
    'explainer',
    (model, abortSignal) =>
      ai.models.generateContent({
        model,
        contents: `Extracted document JSON:\n${JSON.stringify(reader, null, 2)}`,
        config: {
          abortSignal,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: explainerResponseSchema,
        },
      }),
    {
      perAttemptTimeoutMs: 18_000,
      timeoutMessage: 'Explainer agent timed out while generating explanation.',
    }
  );

  const parsed = parseJsonSafely<{
    urduHeadline: string;
    urduExplanation: string;
    englishHeadline: string;
    englishExplanation: string;
    ttsScriptUrdu: string;
  }>(response.text ?? '', 'Explainer');

  let urduExplanation = parsed.urduExplanation.trim();
  let ttsScriptUrdu = parsed.ttsScriptUrdu.trim();
  let uncertaintyNoteUrdu: string | null = null;
  let uncertaintyNoteEnglish: string | null = null;

  if (uncertain) {
    uncertaintyNoteUrdu = MANDATORY_UNCERTAINTY_URDU;
    uncertaintyNoteEnglish = MANDATORY_UNCERTAINTY_ENGLISH;
    if (!urduExplanation.includes(MANDATORY_UNCERTAINTY_URDU)) {
      urduExplanation = `${urduExplanation}\n\n${MANDATORY_UNCERTAINTY_URDU}`;
    }
    if (!ttsScriptUrdu.includes(MANDATORY_UNCERTAINTY_URDU)) {
      ttsScriptUrdu = `${ttsScriptUrdu} ${MANDATORY_UNCERTAINTY_URDU}`;
    }
  }

  return {
    urduHeadline: parsed.urduHeadline.trim(),
    urduExplanation,
    englishHeadline: parsed.englishHeadline.trim(),
    englishExplanation: parsed.englishExplanation.trim(),
    uncertaintyNoteUrdu,
    uncertaintyNoteEnglish,
    ttsScriptUrdu,
  };
}
