import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  FocusClockMode,
  FocusClockState,
  PomodoroPhase,
} from '../types/ultron';

function playTimerChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 1000);
  } catch {
    // ignore Web Audio restriction
  }
}

function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // ignore
    }
  }
}

export function formatClockDisplay(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useFocusClock() {
  const [state, setState] = useState<FocusClockState>(() => ({
    mode: 'pomodoro',
    pomodoroPhase: 'focus',
    running: false,
    remainingSeconds: 25 * 60,
    customMinutes: 15,
    stopwatchSeconds: 0,
    alarmTime: '17:00',
    alarmTriggered: false,
    completedSessionMessage: null,
    notificationPermission:
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported',
  }));

  const lastAlarmFiredMinuteRef = useRef<string>('');

  // Main 1-second tick for Pomodoro, Countdown, Stopwatch, and Alarm check
  useEffect(() => {
    const id = window.setInterval(() => {
      setState((prev) => {
        if (prev.mode === 'alarm') {
          if (!prev.running) return prev;
          const now = new Date();
          const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
            now.getMinutes(),
          ).padStart(2, '0')}`;
          if (hhmm === prev.alarmTime && lastAlarmFiredMinuteRef.current !== hhmm) {
            lastAlarmFiredMinuteRef.current = hhmm;
            playTimerChime();
            sendBrowserNotification('ULTRON Alarm', `Alarm reached (${hhmm}).`);
            return {
              ...prev,
              running: false,
              alarmTriggered: true,
              completedSessionMessage: `Alarm triggered at ${hhmm}.`,
            };
          }
          return prev;
        }

        if (!prev.running) return prev;

        if (prev.mode === 'stopwatch') {
          return { ...prev, stopwatchSeconds: prev.stopwatchSeconds + 1 };
        }

        if (prev.remainingSeconds <= 1) {
          playTimerChime();
          const completedMsg =
            prev.mode === 'pomodoro'
              ? prev.pomodoroPhase === 'focus'
                ? '25-minute Focus session complete! Add a task or schedule your next block?'
                : '5-minute Break complete. Ready for your next focus session.'
              : `${prev.customMinutes}-minute timer complete! Add a task or schedule your next block?`;
          sendBrowserNotification('ULTRON Focus Clock', completedMsg);

          if (prev.mode === 'pomodoro') {
            const nextPhase: PomodoroPhase =
              prev.pomodoroPhase === 'focus' ? 'break' : 'focus';
            return {
              ...prev,
              running: false,
              pomodoroPhase: nextPhase,
              remainingSeconds: nextPhase === 'focus' ? 25 * 60 : 5 * 60,
              completedSessionMessage: completedMsg,
            };
          }

          return {
            ...prev,
            running: false,
            remainingSeconds: 0,
            completedSessionMessage: completedMsg,
          };
        }

        return {
          ...prev,
          remainingSeconds: prev.remainingSeconds - 1,
        };
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, []);

  const switchMode = useCallback((mode: FocusClockMode) => {
    setState((prev) => ({
      ...prev,
      mode,
      running: false,
      alarmTriggered: false,
      completedSessionMessage: null,
      remainingSeconds:
        mode === 'pomodoro'
          ? prev.pomodoroPhase === 'focus'
            ? 25 * 60
            : 5 * 60
          : mode === 'countdown'
            ? prev.customMinutes * 60
            : prev.remainingSeconds,
    }));
  }, []);

  const setPomodoroPhase = useCallback((phase: PomodoroPhase) => {
    setState((prev) => ({
      ...prev,
      mode: 'pomodoro',
      pomodoroPhase: phase,
      running: false,
      remainingSeconds: phase === 'focus' ? 25 * 60 : 5 * 60,
      completedSessionMessage: null,
    }));
  }, []);

  const setCustomMinutes = useCallback((minutes: number) => {
    const safe = Math.min(180, Math.max(1, Math.round(minutes) || 1));
    setState((prev) => ({
      ...prev,
      customMinutes: safe,
      remainingSeconds: prev.mode === 'countdown' && !prev.running ? safe * 60 : prev.remainingSeconds,
    }));
  }, []);

  const setAlarmTime = useCallback((alarmTime: string) => {
    setState((prev) => ({ ...prev, alarmTime, alarmTriggered: false }));
  }, []);

  const start = useCallback(() => {
    setState((prev) => {
      const nextRemaining =
        prev.mode === 'countdown' && prev.remainingSeconds === 0
          ? prev.customMinutes * 60
          : prev.remainingSeconds;
      return {
        ...prev,
        running: true,
        alarmTriggered: false,
        completedSessionMessage: null,
        remainingSeconds: nextRemaining,
      };
    });
  }, []);

  const startFocusMinutes = useCallback((minutes: number) => {
    const safe = Math.min(180, Math.max(1, Math.round(minutes) || 25));
    if (safe === 25) {
      setState((prev) => ({
        ...prev,
        mode: 'pomodoro',
        pomodoroPhase: 'focus',
        running: true,
        remainingSeconds: 25 * 60,
        alarmTriggered: false,
        completedSessionMessage: null,
      }));
    } else {
      setState((prev) => ({
        ...prev,
        mode: 'countdown',
        customMinutes: safe,
        running: true,
        remainingSeconds: safe * 60,
        alarmTriggered: false,
        completedSessionMessage: null,
      }));
    }
  }, []);

  const pause = useCallback(() => {
    setState((prev) => ({ ...prev, running: false }));
  }, []);

  const resume = useCallback(() => {
    setState((prev) => ({ ...prev, running: true }));
  }, []);

  const reset = useCallback(() => {
    setState((prev) => ({
      ...prev,
      running: false,
      alarmTriggered: false,
      completedSessionMessage: null,
      stopwatchSeconds: 0,
      remainingSeconds:
        prev.mode === 'pomodoro'
          ? prev.pomodoroPhase === 'focus'
            ? 25 * 60
            : 5 * 60
          : prev.customMinutes * 60,
    }));
  }, []);

  const dismiss = useCallback(() => {
    setState((prev) => ({
      ...prev,
      alarmTriggered: false,
      completedSessionMessage: null,
    }));
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setState((prev) => ({ ...prev, notificationPermission: perm }));
  }, []);

  return {
    state,
    switchMode,
    setPomodoroPhase,
    setCustomMinutes,
    setAlarmTime,
    start,
    startFocusMinutes,
    pause,
    resume,
    reset,
    dismiss,
    requestNotificationPermission,
  };
}
