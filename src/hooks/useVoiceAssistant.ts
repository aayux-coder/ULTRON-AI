import { useCallback, useEffect, useRef, useState } from 'react';
import type { MicrophoneMode } from '../types/ultron';

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export type MicPermissionStatus = 'prompt' | 'granted' | 'denied' | 'unsupported';

interface UseVoiceAssistantOptions {
  microphoneMode: MicrophoneMode;
  isBusy: boolean; // true while thinking or speaking
  onCommand: (commandText: string) => void;
  onPermissionError?: (message: string) => void;
}

const WAKE_WORD_REGEX = /\b(?:hey|ok|okay|a)\s*,?\s*(?:ultron|ultran|altron|ultra\s+on)\b/i;

function playWakeChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
    setTimeout(() => void ctx.close(), 300);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function useVoiceAssistant({
  microphoneMode,
  isBusy,
  onCommand,
  onPermissionError,
}: UseVoiceAssistantOptions) {
  const SpeechCtor =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : undefined;

  const speechSupported = Boolean(SpeechCtor);

  const [permissionStatus, setPermissionStatus] = useState<MicPermissionStatus>(() =>
    speechSupported ? 'prompt' : 'unsupported',
  );
  const [wakeArmed, setWakeArmed] = useState(false);
  const [isCapturingCommand, setIsCapturingCommand] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [wakeStatusText, setWakeStatusText] = useState(
    speechSupported
      ? 'Wake listener idle — enable mic to listen for "Hey Ultron"'
      : 'Speech recognition unavailable in this browser — use text chat',
  );

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const wakeArmedRef = useRef(false);
  const capturingCommandRef = useRef(false);
  const awaitNextUtteranceRef = useRef(false);
  const pushToTalkActiveRef = useRef(false);
  const isBusyRef = useRef(isBusy);
  const modeRef = useRef(microphoneMode);
  const onCommandRef = useRef(onCommand);
  const onPermissionErrorRef = useRef(onPermissionError);
  const commandTimeoutRef = useRef<number | null>(null);

  isBusyRef.current = isBusy;
  modeRef.current = microphoneMode;
  onCommandRef.current = onCommand;
  onPermissionErrorRef.current = onPermissionError;

  const clearCommandTimeout = useCallback(() => {
    if (commandTimeoutRef.current !== null) {
      window.clearTimeout(commandTimeoutRef.current);
      commandTimeoutRef.current = null;
    }
  }, []);

  const stopRecognitionInstance = useCallback(() => {
    clearCommandTimeout();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
  }, [clearCommandTimeout]);

  const requestMicPermission = useCallback(async (): Promise<boolean> => {
    if (!speechSupported) {
      setPermissionStatus('unsupported');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      // Browser supports SpeechRecognition directly without mediaDevices precheck
      setPermissionStatus('granted');
      return true;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setPermissionStatus('granted');
      return true;
    } catch {
      setPermissionStatus('denied');
      setWakeArmed(false);
      wakeArmedRef.current = false;
      setWakeStatusText(
        'Microphone access denied. Use Push-to-Talk after granting permission, or type in Chat.',
      );
      onPermissionErrorRef.current?.(
        'Microphone access was denied. Enable microphone permission in your browser settings, or continue using text chat.',
      );
      return false;
    }
  }, [speechSupported]);

  const startRecognitionSession = useCallback(
    (kind: 'wake' | 'ptt') => {
      if (!SpeechCtor) return;
      stopRecognitionInstance();

      const recognition = new SpeechCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = kind === 'wake';

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interim = '';
        let finalText = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalText += ` ${text}`;
          } else {
            interim += ` ${text}`;
          }
        }

        const cleanInterim = interim.trim();
        const cleanFinal = finalText.trim();

        if (kind === 'ptt') {
          setInterimTranscript(cleanFinal || cleanInterim);
          if (cleanFinal) {
            pushToTalkActiveRef.current = false;
            capturingCommandRef.current = false;
            setIsCapturingCommand(false);
            setInterimTranscript('');
            stopRecognitionInstance();
            onCommandRef.current(cleanFinal);
          }
          return;
        }

        // Wake-word mode
        if (awaitNextUtteranceRef.current) {
          setInterimTranscript(cleanFinal || cleanInterim);
          if (cleanFinal) {
            awaitNextUtteranceRef.current = false;
            capturingCommandRef.current = false;
            setIsCapturingCommand(false);
            setInterimTranscript('');
            clearCommandTimeout();
            setWakeStatusText('Listening for "Hey Ultron"...');
            onCommandRef.current(cleanFinal);
          }
          return;
        }

        const combined = (cleanFinal || cleanInterim).trim();
        const wakeMatch = combined.match(WAKE_WORD_REGEX);
        if (wakeMatch) {
          const matchIdx = wakeMatch.index ?? 0;
          const afterWake = combined
            .slice(matchIdx + wakeMatch[0].length)
            .replace(/^[\s,.:;!?-]+/, '')
            .trim();

          if (cleanFinal && afterWake.length >= 2) {
            playWakeChime();
            setInterimTranscript('');
            onCommandRef.current(afterWake);
          } else if (cleanFinal && afterWake.length < 2) {
            playWakeChime();
            awaitNextUtteranceRef.current = true;
            capturingCommandRef.current = true;
            setIsCapturingCommand(true);
            setInterimTranscript('');
            setWakeStatusText('Wake phrase detected — speak your command...');
            clearCommandTimeout();
            commandTimeoutRef.current = window.setTimeout(() => {
              awaitNextUtteranceRef.current = false;
              capturingCommandRef.current = false;
              setIsCapturingCommand(false);
              setInterimTranscript('');
              setWakeStatusText('Listening for "Hey Ultron"...');
            }, 9000);
          } else {
            // Interim wake phrase spotted — light up listening visual early
            capturingCommandRef.current = true;
            setIsCapturingCommand(true);
            setInterimTranscript(afterWake || 'Hey Ultron...');
          }
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setPermissionStatus('denied');
          setWakeArmed(false);
          wakeArmedRef.current = false;
          pushToTalkActiveRef.current = false;
          capturingCommandRef.current = false;
          setIsCapturingCommand(false);
          setWakeStatusText('Microphone blocked. Use text chat or allow mic access.');
          onPermissionErrorRef.current?.(
            'Microphone permission was denied. You can still type commands in Chat or re-enable mic access in browser settings.',
          );
          stopRecognitionInstance();
          return;
        }
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (kind === 'ptt') {
          if (pushToTalkActiveRef.current) {
            pushToTalkActiveRef.current = false;
            capturingCommandRef.current = false;
            setIsCapturingCommand(false);
            setInterimTranscript('');
          }
          // Resume wake-word listener if armed
          if (wakeArmedRef.current && modeRef.current === 'wake-word' && !isBusyRef.current) {
            setTimeout(() => startRecognitionSession('wake'), 250);
          }
          return;
        }

        // Auto-restart wake listener if still armed and not busy
        if (wakeArmedRef.current && modeRef.current === 'wake-word' && !isBusyRef.current) {
          setTimeout(() => {
            if (wakeArmedRef.current && !isBusyRef.current && !pushToTalkActiveRef.current) {
              startRecognitionSession('wake');
            }
          }, 300);
        }
      };

      try {
        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        // Ignore duplicate start race
      }
    },
    [SpeechCtor, clearCommandTimeout, stopRecognitionInstance],
  );

  // Pause wake listener while ULTRON is thinking/speaking, resume when idle
  useEffect(() => {
    if (!wakeArmed || microphoneMode !== 'wake-word') return;
    if (isBusy) {
      stopRecognitionInstance();
    } else if (!pushToTalkActiveRef.current && !recognitionRef.current) {
      startRecognitionSession('wake');
    }
  }, [isBusy, microphoneMode, startRecognitionSession, stopRecognitionInstance, wakeArmed]);

  // Clean up when switching away from wake-word mode or unmounting
  useEffect(() => {
    if (microphoneMode !== 'wake-word' && wakeArmed) {
      setWakeArmed(false);
      wakeArmedRef.current = false;
      awaitNextUtteranceRef.current = false;
      setWakeStatusText('Push-to-Talk mode active');
      stopRecognitionInstance();
    }
  }, [microphoneMode, stopRecognitionInstance, wakeArmed]);

  useEffect(() => {
    return () => {
      stopRecognitionInstance();
    };
  }, [stopRecognitionInstance]);

  const toggleWakeListener = useCallback(async () => {
    if (!speechSupported) {
      onPermissionErrorRef.current?.(
        'Voice wake-word detection is not supported in this browser. Please use text chat or a Chromium-based browser.',
      );
      return;
    }
    if (wakeArmedRef.current) {
      wakeArmedRef.current = false;
      awaitNextUtteranceRef.current = false;
      capturingCommandRef.current = false;
      setWakeArmed(false);
      setIsCapturingCommand(false);
      setInterimTranscript('');
      setWakeStatusText('Wake listener paused');
      stopRecognitionInstance();
      return;
    }

    const granted = await requestMicPermission();
    if (!granted) return;

    wakeArmedRef.current = true;
    setWakeArmed(true);
    setWakeStatusText('Listening for "Hey Ultron"...');
    if (!isBusyRef.current) {
      startRecognitionSession('wake');
    }
  }, [requestMicPermission, speechSupported, startRecognitionSession, stopRecognitionInstance]);

  const triggerPushToTalk = useCallback(async () => {
    if (!speechSupported) {
      onPermissionErrorRef.current?.(
        'Web Speech API is unavailable in this browser. Please type your command in the chat bar.',
      );
      return;
    }

    if (pushToTalkActiveRef.current) {
      pushToTalkActiveRef.current = false;
      capturingCommandRef.current = false;
      setIsCapturingCommand(false);
      setInterimTranscript('');
      stopRecognitionInstance();
      return;
    }

    const granted = await requestMicPermission();
    if (!granted) return;

    playWakeChime();
    pushToTalkActiveRef.current = true;
    capturingCommandRef.current = true;
    setIsCapturingCommand(true);
    setInterimTranscript('');
    startRecognitionSession('ptt');
  }, [requestMicPermission, speechSupported, startRecognitionSession, stopRecognitionInstance]);

  return {
    speechSupported,
    permissionStatus,
    wakeArmed,
    isCapturingCommand,
    interimTranscript,
    wakeStatusText,
    toggleWakeListener,
    triggerPushToTalk,
    requestMicPermission,
  };
}
