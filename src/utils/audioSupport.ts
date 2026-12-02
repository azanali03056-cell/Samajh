export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
}

export type AudioPlayerMode = 'server_wav' | 'browser_tts' | 'server_pending' | 'unavailable';

export function findUrduBrowserVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  if (!voices || voices.length === 0) return null;
  const exactPk = voices.find((v) => v.lang.toLowerCase() === 'ur-pk');
  if (exactPk) return exactPk;
  const anyUr = voices.find((v) => {
    const code = v.lang.toLowerCase();
    return code === 'ur' || code.startsWith('ur-') || code.startsWith('ur_');
  });
  return anyUr ?? null;
}

export function resolveAudioPlayerMode(params: {
  hasServerAudio: boolean;
  serverAudioFailed: boolean;
  demoMode: boolean;
  readOnlyPreview: boolean;
  hasSpeechSynthesis: boolean;
  hasUrduVoice: boolean;
}): AudioPlayerMode {
  if (params.hasServerAudio && !params.serverAudioFailed) {
    return 'server_wav';
  }
  if (params.hasSpeechSynthesis && params.hasUrduVoice) {
    return 'browser_tts';
  }
  if (params.demoMode || params.readOnlyPreview || params.serverAudioFailed) {
    return 'unavailable';
  }
  return 'server_pending';
}
