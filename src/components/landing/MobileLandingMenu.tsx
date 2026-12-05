import React, { useEffect } from 'react';
import type { NavTab, ThemePreference } from '../../types/ultron';

interface MobileLandingMenuProps {
  isOpen: boolean;
  isSignedIn: boolean;
  isBusyAuth: boolean;
  theme: ThemePreference;
  onClose: () => void;
  onNavigateHome: () => void;
  onNavigateApp: (tab: NavTab) => void;
  onSignIn: () => void;
  onCycleTheme: () => void;
}

export const MobileLandingMenu: React.FC<MobileLandingMenuProps> = ({
  isOpen,
  isSignedIn,
  isBusyAuth,
  theme,
  onClose,
  onNavigateHome,
  onNavigateApp,
  onSignIn,
  onCycleTheme,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const choose = (action: () => void) => {
    onClose();
    action();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ULTRON Mobile Navigation"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-black/92 px-6 py-6 text-white backdrop-blur-2xl md:hidden"
    >
      {/* Top row */}
      <div className="flex items-center justify-between border-b border-white/15 pb-4">
        <div className="flex items-center gap-3">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6 text-white"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <div>
            <div className="text-sm font-semibold tracking-[0.22em] text-white">
              ULTRON
            </div>
            <div className="text-[10px] tracking-[0.18em] text-neutral-400">
              PERSONAL AI CORE
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-white transition hover:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Main links */}
      <nav className="flex flex-col gap-3 py-6" aria-label="Mobile Menu Links">
        <button
          type="button"
          onClick={() => choose(onNavigateHome)}
          className="metallic-pill-shine w-full rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4 text-left text-base font-medium text-white transition hover:border-white/30 hover:bg-white/[0.1] focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          Home
        </button>
        <button
          type="button"
          onClick={() => choose(() => onNavigateApp('command-center'))}
          className="metallic-pill-shine w-full rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4 text-left text-base font-medium text-neutral-200 transition hover:border-white/30 hover:bg-white/[0.1] hover:text-white focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          Command Center
        </button>
        <button
          type="button"
          onClick={() => choose(() => onNavigateApp('tasks'))}
          className="metallic-pill-shine w-full rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4 text-left text-base font-medium text-neutral-200 transition hover:border-white/30 hover:bg-white/[0.1] hover:text-white focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          Tasks
        </button>
        <button
          type="button"
          onClick={() => choose(() => onNavigateApp('plan'))}
          className="metallic-pill-shine w-full rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4 text-left text-base font-medium text-neutral-200 transition hover:border-white/30 hover:bg-white/[0.1] hover:text-white focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          Today’s Plan
        </button>
      </nav>

      {/* Bottom controls */}
      <div className="space-y-3 border-t border-white/15 pt-5">
        <button
          type="button"
          onClick={onCycleTheme}
          className="flex w-full items-center justify-between rounded-2xl border border-white/15 bg-white/[0.05] px-5 py-3.5 text-sm text-neutral-300 transition hover:bg-white/[0.1] focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          <span>Theme Preference</span>
          <span className="capitalize font-medium text-white">{theme}</span>
        </button>

        {isSignedIn ? (
          <button
            type="button"
            onClick={() => choose(() => onNavigateApp('command-center'))}
            className="metallic-pill-shine flex w-full items-center justify-center rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-300 px-6 py-4 text-sm font-semibold text-neutral-950 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_10px_30px_rgba(255,255,255,0.16)] transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-white"
          >
            Open Command Center
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusyAuth}
            onClick={() => choose(onSignIn)}
            className="metallic-pill-shine flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-300 px-6 py-4 text-sm font-semibold text-neutral-950 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_10px_30px_rgba(255,255,255,0.16)] transition hover:brightness-105 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-white"
          >
            <span>{isBusyAuth ? 'Connecting to Google...' : 'Start ULTRON'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
