import { useCallback, useEffect, useRef, useState } from 'react';
import { requestUltronSpeech } from '../services/api';
import { cleanTextForClientSpeech } from '../utils/taskHelpers';

interface UseVoiceOutputOptions {
  voiceEnabled: boolean;
  voiceVolume: number; // 0..1
  onSpeakingChange?: (speaking: boolean) => void;
  onVoiceFailure?: (reason: string) => void;
}

export function useVoiceOutput({
  voiceEnabled,
  voiceVolume,
  onSpeakingChange,
  onVoiceFailure,
}: UseVoiceOutputOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [lastSpokenText, setLastSpokenText] = useState<string | null>(null);
  const [lastVoiceError, setLastVoiceError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const volumeRef = useRef(voiceVolume);
  const onSpeakingChangeRef = useRef(onSpeakingChange);
  const onVoiceFailureRef = useRef(onVoiceFailure);

  volumeRef.current = Math.min(1, Math.max(0, voiceVolume));
  onSpeakingChangeRef.current = onSpeakingChange;
  onVoiceFailureRef.current = onVoiceFailure;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volumeRef.current;
    }
  }, [voiceVolume]);

  const clearPulse = useCallback(() => {
    if (pulseTimerRef.current !== null) {
      window.clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
  }, []);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    clearPulse();
    if (audioRef.current) {
      const activeAudio = audioRef.current;
      // Detach handlers before clearing src so Chromium never fires a spurious MEDIA_ERR_SRC_NOT_SUPPORTED
      activeAudio.onplay = null;
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.removeAttribute('src');
      activeAudio.load();
      audioRef.current = null;
    }
    revokeObjectUrl();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setAudioLevel(0);
    setIsSpeaking(false);
    onSpeakingChangeRef.current?.(false);
  }, [clearPulse, revokeObjectUrl]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const speakWithBrowserFallback = useCallback((cleaned: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !cleaned) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.rate = 1.02;
    utterance.pitch = 0.92;
    utterance.volume = volumeRef.current;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find(
        (v) => /en/i.test(v.lang) && /(google|natural|daniel|guy|david)/i.test(v.name),
      ) || voices.find((v) => /en/i.test(v.lang));
    if (preferred) utterance.voice = preferred;

    utterance.onstart = () => {
      setIsSpeaking(true);
      setAudioLevel(0.48);
      onSpeakingChangeRef.current?.(true);
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      setAudioLevel(0);
      onSpeakingChangeRef.current?.(false);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setAudioLevel(0);
      onSpeakingChangeRef.current?.(false);
    };

    window.speechSynthesis.speak(utterance);
  }, []);

  const speakText = useCallback(
    async (
      rawText: string,
      options?: { force?: boolean; allowDemoTts?: boolean },
    ): Promise<{ ok: boolean; reason?: string }> => {
      const force = Boolean(options?.force);
      const allowDemoTts = options?.allowDemoTts ?? true;

      if (!voiceEnabled && !force) return { ok: true };

      const cleaned = cleanTextForClientSpeech(rawText);
      if (!cleaned) return { ok: true };

      stopSpeaking();
      setLastSpokenText(cleaned);
      setLastVoiceError(null);

      const result = await requestUltronSpeech(cleaned);

      if (result.mode === 'unconfigured') {
        if (allowDemoTts) {
          speakWithBrowserFallback(result.cleanedText || cleaned);
          return { ok: true };
        }
        const msg = result.reason || 'ElevenLabs API key is not configured.';
        setLastVoiceError(msg);
        return { ok: false, reason: msg };
      }

      if (result.mode === 'failed') {
        setLastVoiceError(result.reason);
        onVoiceFailureRef.current?.(result.reason);
        return { ok: false, reason: result.reason };
      }

      if (!result.blob.type.toLowerCase().startsWith('audio/')) {
        const msg = import.meta.env.DEV
          ? `Invalid audio blob type "${result.blob.type || 'unknown'}" (HTTP ${result.status}).`
          : 'Received invalid audio data from speech service.';
        setLastVoiceError(msg);
        onVoiceFailureRef.current?.(msg);
        return { ok: false, reason: msg };
      }

      const url = URL.createObjectURL(
        new Blob([result.blob], { type: 'audio/mpeg' }),
      );
      objectUrlRef.current = url;

      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.volume = volumeRef.current;
      audioRef.current = audio;

      audio.onplay = () => {
        setIsSpeaking(true);
        onSpeakingChangeRef.current?.(true);
        clearPulse();
        let phase = 0;
        pulseTimerRef.current = window.setInterval(() => {
          phase += 0.45;
          setAudioLevel(0.35 + 0.45 * Math.abs(Math.sin(phase)));
        }, 75);
      };

      audio.onended = () => {
        // Revoke object URL only after playback ends
        stopSpeaking();
      };

      audio.onerror = () => {
        const mediaErr = audio.error;
        const devDetail = import.meta.env.DEV
          ? ` (MediaError code ${mediaErr?.code ?? 'unknown'}, HTTP ${result.status}, Content-Type: ${result.contentType}, ${result.bytes} bytes)`
          : '';
        const msg = `Browser failed to decode or play the ElevenLabs audio stream.${devDetail}`;
        stopSpeaking();
        setLastVoiceError(msg);
        onVoiceFailureRef.current?.(msg);
      };

      try {
        await audio.play();
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Browser blocked automatic audio playback. Click "Test Voice" or "Replay" to hear audio.'
            : `Audio playback failed to start${
                import.meta.env.DEV && err instanceof Error ? `: ${err.message}` : '.'
              }`;
        stopSpeaking();
        setLastVoiceError(msg);
        onVoiceFailureRef.current?.(msg);
        return { ok: false, reason: msg };
      }
    },
    [clearPulse, speakWithBrowserFallback, stopSpeaking, voiceEnabled],
  );

  const replayLast = useCallback(
    (allowDemoTts = true) => {
      if (!lastSpokenText) return;
      void speakText(lastSpokenText, { force: true, allowDemoTts });
    },
    [lastSpokenText, speakText],
  );

  return {
    isSpeaking,
    audioLevel,
    lastSpokenText,
    lastVoiceError,
    speakText,
    stopSpeaking,
    replayLast,
  };
}
