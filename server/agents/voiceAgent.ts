import { getConfiguredTtsModel, getErrorStatus, getGeminiClient, sanitizeDiagnosticText, withRetry } from '../geminiClient.ts';

export interface VoiceSynthesisResult {
  audioBase64Wav: string;
  mimeType: 'audio/wav';
}

export interface VoiceAgentOptions {
  maxRetries?: number;
  timeoutMs?: number;
}

export async function runVoiceAgent(
  ttsScriptUrdu: string,
  options: VoiceAgentOptions = {}
): Promise<VoiceSynthesisResult> {
  const cleanScript = ttsScriptUrdu.trim();
  if (!cleanScript) {
    throw new Error('Cannot generate Urdu audio from an empty explanation.');
  }

  const maxRetries = options.maxRetries ?? 1;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const ai = getGeminiClient();
  const ttsModel = getConfiguredTtsModel();

  const runSingleAttempt = async (): Promise<any> => {
    const startedAt = Date.now();
    try {
      const interaction = await ai.interactions.create({
        model: ttsModel,
        input: [
          {
            type: 'text',
            text: cleanScript,
            annotations: [
              {
                type: 'speech_metadata',
                style:
                  'Calm, warm, respectful Pakistani Urdu narrator speaking clearly and steadily for elderly listeners, pronouncing rupees amounts and dates distinctly',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'ur',
              voice: 'Kore',
            },
          ],
        },
      });

      return interaction;
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const status = getErrorStatus(err);
      const safeMsg = sanitizeDiagnosticText(err instanceof Error ? err.message : String(err));
      console.warn(
        `[Gemini] stage=voice model=${ttsModel} status=${status ?? 'ERR'} latencyMs=${latencyMs} error=${safeMsg}`
      );
      throw err;
    }
  };

  const interaction = await withRetry(runSingleAttempt, maxRetries);

  const audio = (interaction as Record<string, any>)?.output_audio;
  const base64Audio = audio?.data;

  if (!base64Audio) {
    throw new Error('Urdu voice synthesis did not return audio data.');
  }

  return {
    audioBase64Wav: base64Audio,
    mimeType: 'audio/wav',
  };
}
