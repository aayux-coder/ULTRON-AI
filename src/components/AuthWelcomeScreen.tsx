import React from 'react';
import { AlertCircle, Cpu, Loader2, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { ThemePreference } from '../types/ultron';
import { HolographicOrb } from './HolographicOrb';

interface AuthWelcomeScreenProps {
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  authError: string | null;
  firebaseConfigured: boolean;
  theme: ThemePreference;
  resolvedTheme: 'dark' | 'light';
  onCycleTheme: () => void;
  onGoogleSignIn: () => void;
}

export const AuthWelcomeScreen: React.FC<AuthWelcomeScreenProps> = ({
  isCheckingAuth,
  isSigningIn,
  authError,
  firebaseConfigured,
  theme,
  resolvedTheme,
  onCycleTheme,
  onGoogleSignIn,
}) => {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Background holographic accents */}
      <div className="pointer-events-none absolute inset-0 hud-grid opacity-80" />
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-cyan-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 h-80 w-80 rounded-full bg-violet-500/15 blur-3xl" />

      {/* Top-right Theme Switcher */}
      <div className="fixed right-5 top-5 z-20">
        <button
          type="button"
          onClick={onCycleTheme}
          title={`Theme: ${theme}`}
          className="glass-panel inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-cyan-400/50 dark:text-slate-200"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-300" />
          ) : (
            <Moon className="h-4 w-4 text-sky-600" />
          )}
          <span className="capitalize">{theme} Mode</span>
        </button>
      </div>

      {/* Main Welcome Card */}
      <div className="glass-panel relative z-10 w-full max-w-md rounded-3xl p-8 text-center shadow-2xl">
        {/* Holographic Logo Badge */}
        <div className="mx-auto mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-[11px] font-semibold tracking-[0.2em] text-cyan-700 dark:text-cyan-300">
          <Cpu className="h-3.5 w-3.5" />
          <span className="font-display">ULTRON AI CORE</span>
        </div>

        <div className="my-2 flex justify-center">
          <HolographicOrb
            state={isCheckingAuth || isSigningIn ? 'thinking' : 'idle'}
            resolvedTheme={resolvedTheme}
          />
        </div>

        <h1 className="font-display text-2xl font-bold tracking-[0.18em] text-slate-900 dark:text-white">
          ULTRON
        </h1>
        <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          Your personal AI command center.
        </p>

        {isCheckingAuth ? (
          <div className="mt-7 flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-cyan-500/20 bg-slate-100/80 py-5 dark:bg-slate-900/60">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-500 dark:text-cyan-300" />
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Verifying authentication session...
            </span>
          </div>
        ) : (
          <div className="mt-7 space-y-4">
            {authError && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3.5 text-left text-xs text-rose-700 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-300" />
                <p className="leading-relaxed">{authError}</p>
              </div>
            )}

            {!firebaseConfigured && !authError && (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-left text-xs text-amber-800 dark:text-amber-200">
                <div className="font-semibold">Firebase Configuration Required</div>
                <p className="mt-1 opacity-90">
                  Add your <code className="font-mono">VITE_FIREBASE_*</code> variables to{' '}
                  <code className="font-mono">.env</code> to enable Google Sign-In and Firestore sync.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={isSigningIn}
              onClick={onGoogleSignIn}
              className="group flex w-full items-center justify-center gap-3 rounded-2xl border border-cyan-500/40 bg-gradient-to-r from-cyan-500 to-sky-500 px-5 py-3.5 text-sm font-semibold text-slate-950 shadow-[0_8px_30px_rgba(6,182,212,0.3)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Connecting to Google...</span>
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#0f172a"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Private workspace synced securely per account</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
