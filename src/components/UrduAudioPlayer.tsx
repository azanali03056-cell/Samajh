import { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { AppLanguage } from '../../shared/types.ts';
import { t } from '../i18n/translations.ts';
import { generateUrduTtsApi } from '../services/apiClient.ts';
import { findUrduBrowserVoice, resolveAudioPlayerMode } from '../utils/audioSupport.ts';

interface UrduAudioPlayerProps {
  lang: AppLanguage;
  ttsScriptUrdu: string;
  initialAudioBase64?: string | null;
  initialAudioError?: string | null;
  readOnlyPreview?: boolean;
  demoMode?: boolean;
}

export function UrduAudioPlayer({
  lang,
  ttsScriptUrdu,
  initialAudioBase64 = null,
  initialAudioError = null,
  readOnlyPreview = false,
  demoMode = false,
}: UrduAudioPlayerProps) {
  const copy = t(lang);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string | null>(
    initialAudioBase64 ? `data:audio/wav;base64,${initialAudioBase64}` : null
  );
  const [serverAudioFailed, setServerAudioFailed] = useState(Boolean(initialAudioError));
  const [urduVoice, setUrduVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPausedSpeech, setIsPausedSpeech] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialAudioError);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  const hasSpeechSynthesis =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  // Detect real browser Urdu TTS voice
  useEffect(() => {
    if (!hasSpeechSynthesis) {
      setUrduVoice(null);
      return;
    }

    const updateVoices = () => {
      try {
        const voices = window.speechSynthesis.getVoices();
        setUrduVoice(findUrduBrowserVoice(voices));
      } catch {
        setUrduVoice(null);
      }
    };

    updateVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', updateVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', updateVoices);
    };
  }, [hasSpeechSynthesis]);

  // Detect soft initial timeout so logged-in users can still generate audio on demand
  const isInitialSoftTimeout = Boolean(
    initialAudioError && initialAudioError.toLowerCase().includes('timed out')
  );

  // Reset audio state when script or server audio prop changes
  useEffect(() => {
    const currentAudioEl = audioRef.current;
    if (hasSpeechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (currentAudioEl && !currentAudioEl.paused) {
      currentAudioEl.pause();
    }
    if (initialAudioBase64) {
      setAudioSrc(`data:audio/wav;base64,${initialAudioBase64}`);
      setServerAudioFailed(false);
      setErrorMsg(null);
    } else {
      setAudioSrc(null);
      setServerAudioFailed(Boolean(initialAudioError) && !isInitialSoftTimeout);
      setErrorMsg(initialAudioError);
    }
    setIsPlaying(false);
    setIsPausedSpeech(false);
    setCurrentTime(0);
    setDuration(0);

    return () => {
      if (hasSpeechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
  }, [initialAudioBase64, initialAudioError, isInitialSoftTimeout, ttsScriptUrdu, hasSpeechSynthesis]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const mode = resolveAudioPlayerMode({
    hasServerAudio: Boolean(audioSrc),
    serverAudioFailed,
    demoMode,
    readOnlyPreview,
    hasSpeechSynthesis,
    hasUrduVoice: Boolean(urduVoice),
  });

  const handleGenerateAndPlay = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const base64 = await generateUrduTtsApi(ttsScriptUrdu);
      const src = `data:audio/wav;base64,${base64}`;
      setAudioSrc(src);
      setServerAudioFailed(false);
      setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.playbackRate = playbackRate;
          void audioRef.current.play().catch(() => {
            setServerAudioFailed(true);
            setErrorMsg(copy.audioPlaybackError);
          });
        }
      }, 60);
    } catch (err) {
      setServerAudioFailed(true);
      setErrorMsg(err instanceof Error ? err.message : copy.audioPlaybackError);
    } finally {
      setIsLoading(false);
    }
  };

  const startBrowserSpeech = () => {
    if (!hasSpeechSynthesis || !urduVoice || !ttsScriptUrdu.trim()) {
      setErrorMsg(copy.audioUnavailableMsg);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(ttsScriptUrdu);
    utterance.voice = urduVoice;
    utterance.lang = urduVoice.lang || 'ur-PK';
    utterance.rate = playbackRate;
    utterance.onstart = () => {
      setIsPlaying(true);
      setIsPausedSpeech(false);
      setErrorMsg(null);
    };
    utterance.onpause = () => {
      setIsPlaying(false);
      setIsPausedSpeech(true);
    };
    utterance.onresume = () => {
      setIsPlaying(true);
      setIsPausedSpeech(false);
    };
    utterance.onend = () => {
      setIsPlaying(false);
      setIsPausedSpeech(false);
    };
    utterance.onerror = () => {
      setIsPlaying(false);
      setIsPausedSpeech(false);
      setUrduVoice(null);
      setErrorMsg(copy.audioPlaybackError);
    };
    window.speechSynthesis.speak(utterance);
  };

  const togglePlay = async () => {
    if (mode === 'server_pending') {
      await handleGenerateAndPlay();
      return;
    }

    if (mode === 'browser_tts') {
      if (isPlaying) {
        window.speechSynthesis.pause();
        setIsPlaying(false);
        setIsPausedSpeech(true);
      } else if (isPausedSpeech && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setIsPlaying(true);
        setIsPausedSpeech(false);
      } else {
        startBrowserSpeech();
      }
      return;
    }

    const el = audioRef.current;
    if (!el) return;
    try {
      if (el.paused) {
        await el.play();
      } else {
        el.pause();
      }
    } catch {
      setServerAudioFailed(true);
      setErrorMsg(copy.audioPlaybackError);
    }
  };

  const handleReplay = async () => {
    if (mode === 'browser_tts') {
      startBrowserSpeech();
      return;
    }
    const el = audioRef.current;
    if (!el) return;
    try {
      el.currentTime = 0;
      await el.play();
    } catch {
      setServerAudioFailed(true);
      setErrorMsg(copy.audioPlaybackError);
    }
  };

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec <= 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  // Unavailable state (State C): Prominent visible panel with disabled button, never a fake player
  if (mode === 'unavailable') {
    return (
      <section
        aria-label={copy.listenTitle}
        data-testid="urdu-audio-panel"
        data-audio-mode="unavailable"
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        className="bg-[#F8FAF9] border border-[#C6DFD4] rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[#0F6248]">
            <Volume2 className="w-6 h-6 shrink-0" aria-hidden="true" />
            <h3 className="text-lg sm:text-xl font-bold text-[#111C17]">{copy.listenTitle}</h3>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="inline-flex items-center justify-center gap-2.5 min-h-[50px] px-6 py-3 rounded-xl bg-[#E2E8F0] text-[#475569] border border-[#CBD5E1] text-base font-bold cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <VolumeX className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{copy.audioUnavailableButton}</span>
          </button>

          <p role="status" className="text-sm sm:text-base text-[#3E4F46] leading-relaxed">
            {copy.audioUnavailableMsg}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={copy.listenTitle}
      data-testid="urdu-audio-panel"
      data-audio-mode={mode}
      dir={lang === 'ur' ? 'rtl' : 'ltr'}
      className="bg-[#F0F7F4] border border-[#C6DFD4] rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-[#0F6248]">
          <Volume2 className="w-6 h-6 shrink-0" aria-hidden="true" />
          <div>
            <h3 className="text-xl font-bold text-[#111C17]">{copy.listenTitle}</h3>
            {mode === 'browser_tts' && (
              <p className="text-xs text-[#3E4F46]">{copy.audioBrowserNotice}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label={copy.audioSpeedLabel}>
          {[0.85, 1, 1.15].map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => setPlaybackRate(rate)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-sm font-mono-tabular font-semibold border transition-colors ${
                playbackRate === rate
                  ? 'bg-[#0F6248] text-white border-[#0F6248]'
                  : 'bg-white text-[#1E2E26] border-[#C6DFD4] hover:bg-[#F8FAF9]'
              }`}
              dir="ltr"
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>

      {mode === 'server_wav' && audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onError={() => {
            setIsPlaying(false);
            setServerAudioFailed(true);
            setErrorMsg(copy.audioPlaybackError);
          }}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        />
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={togglePlay}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-3 min-h-[56px] px-8 py-3.5 rounded-xl bg-[#0F6248] hover:bg-[#0B4D38] text-white text-lg font-bold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin shrink-0" aria-hidden="true" />
              <span>{copy.loadingAudio}</span>
            </>
          ) : isPlaying ? (
            <>
              <Pause className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>{copy.pauseAudio}</span>
            </>
          ) : (
            <>
              <Play className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>
                {mode === 'server_pending' ? copy.generateAudio : copy.playAudio}
              </span>
            </>
          )}
        </button>

        {(mode === 'server_wav' || (mode === 'browser_tts' && (isPlaying || isPausedSpeech))) && (
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-white border border-[#C6DFD4] text-[#111C17] font-semibold hover:bg-[#F8FAF9] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{copy.replayAudio}</span>
          </button>
        )}
      </div>

      {mode === 'server_wav' && audioSrc && (
        <div className="space-y-1.5 pt-1" dir="ltr">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime}
            onChange={(e) => {
              const next = Number(e.target.value);
              setCurrentTime(next);
              if (audioRef.current) {
                audioRef.current.currentTime = next;
              }
            }}
            aria-label={copy.audioProgressLabel}
            className="w-full accent-[#0F6248] cursor-pointer"
          />
          <div className="flex justify-between text-xs font-mono-tabular text-[#3E4F46]">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-sm font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">
          {errorMsg}
        </p>
      )}
    </section>
  );
}
