import React, { useState } from 'react';
import type { NavTab, ThemePreference } from '../../types/ultron';
import { MobileLandingMenu } from './MobileLandingMenu';

interface LandingHeaderProps {
  isSignedIn: boolean;
  isBusyAuth: boolean;
  theme: ThemePreference;
  onCycleTheme: () => void;
  onNavigateHome: () => void;
  onNavigateApp: (tab: NavTab) => void;
  onSignIn: () => void;
}

const CENTER_LINKS: Array<{ label: string; target: 'home' | NavTab }> = [
  { label: 'Home', target: 'home' },
  { label: 'Command Center', target: 'command-center' },
  { label: 'Tasks', target: 'tasks' },
  { label: 'Today’s Plan', target: 'plan' },
];

export const LandingHeader: React.FC<LandingHeaderProps> = ({
  isSignedIn,
  isBusyAuth,
  theme,
  onCycleTheme,
  onNavigateHome,
  onNavigateApp,
  onSignIn,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header className="relative z-20 mx-auto w-full max-w-7xl px-5 pt-5 sm:px-8 sm:pt-7">
        <div className="flex items-center justify-between md:grid md:grid-cols-3 md:items-center">
          {/* Left: ULTRON Logo + Subtitle */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={onNavigateHome}
              className="group flex items-center gap-3 rounded-full py-1 pr-2 text-left transition focus:outline-none focus:ring-2 focus:ring-white/50"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/[0.06] text-white backdrop-blur-md transition group-hover:border-white/50 group-hover:bg-white/[0.12]">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
                  <circle cx="12" cy="12" r="2.8" />
                </svg>
              </span>
              <span>
                <span className="block text-sm font-semibold tracking-[0.22em] text-white">
                  ULTRON
                </span>
                <span className="block text-[9px] font-medium tracking-[0.2em] text-neutral-400">
                  PERSONAL AI CORE
                </span>
              </span>
            </button>
          </div>

          {/* Center: Dark Translucent Metallic Navigation Pills */}
          <nav
            aria-label="Primary Navigation"
            className="hidden items-center justify-center md:flex"
          >
            <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/55 p-1 shadow-[0_8px_32px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
              {CENTER_LINKS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    item.target === 'home'
                      ? onNavigateHome()
                      : onNavigateApp(item.target)
                  }
                  className={`metallic-pill-shine whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-white/50 ${
                    item.target === 'home'
                      ? 'border border-white/20 bg-white/[0.12] text-white'
                      : 'text-neutral-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </nav>

          {/* Right: White Metallic Primary Action + Subtle Theme Switch */}
          <div className="hidden items-center justify-end gap-2.5 md:flex">
            <button
              type="button"
              onClick={onCycleTheme}
              title={`Theme preference: ${theme}`}
              aria-label={`Theme preference: ${theme}`}
              className="metallic-pill-shine flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 text-[11px] font-medium capitalize text-neutral-300 backdrop-blur-xl transition hover:border-white/35 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/50"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
              <span>{theme}</span>
            </button>

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onNavigateApp('command-center')}
                className="metallic-pill-shine whitespace-nowrap rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-300 px-5 py-2 text-xs font-semibold tracking-wide text-neutral-950 shadow-[0_1px_0_rgba(255,255,255,0.95)_inset,0_8px_28px_rgba(255,255,255,0.14)] transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-white"
              >
                Open Command Center
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusyAuth}
                onClick={onSignIn}
                className="metallic-pill-shine whitespace-nowrap rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-300 px-5 py-2 text-xs font-semibold tracking-wide text-neutral-950 shadow-[0_1px_0_rgba(255,255,255,0.95)_inset,0_8px_28px_rgba(255,255,255,0.14)] transition hover:brightness-105 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-white"
              >
                {isBusyAuth ? 'Signing in...' : 'Start ULTRON'}
              </button>
            )}
          </div>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-label="Open navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/70 text-white backdrop-blur-md transition hover:border-white/50 focus:outline-none focus:ring-2 focus:ring-white/60 md:hidden"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </header>

      <MobileLandingMenu
        isOpen={mobileOpen}
        isSignedIn={isSignedIn}
        isBusyAuth={isBusyAuth}
        theme={theme}
        onClose={() => setMobileOpen(false)}
        onNavigateHome={onNavigateHome}
        onNavigateApp={onNavigateApp}
        onSignIn={onSignIn}
        onCycleTheme={onCycleTheme}
      />
    </>
  );
};
