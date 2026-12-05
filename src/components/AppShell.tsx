import React, { useEffect, useRef, useState } from 'react';
import {
  LogOut,
  Menu,
  Monitor,
  Moon,
  Pause,
  Play,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AuthUserProfile,
  FocusClockState,
  NavTab,
  ThemePreference,
  UltronState,
} from '../types/ultron';
import { formatClockDisplay } from '../hooks/useFocusClock';
import { AppMotionBackdrop } from './AppMotionBackdrop';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  openTasksCount: number;
  ultronState: UltronState;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  theme: ThemePreference;
  resolvedTheme: 'dark' | 'light';
  onCycleTheme: () => void;
  user: AuthUserProfile;
  onSignOut: () => void;
  onOpenLandingHome: () => void;
  focusClock: FocusClockState;
  onToggleFocusClock: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'command-center', label: 'Home' },
  { id: 'chat', label: 'Chat' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'plan', label: 'Today’s Plan' },
  { id: 'google-apps', label: 'Google Apps' },
  { id: 'settings', label: 'Settings' },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  openTasksCount,
  ultronState,
  voiceEnabled,
  onToggleVoice,
  theme,
  resolvedTheme,
  onCycleTheme,
  user,
  onSignOut,
  onOpenLandingHome,
  focusClock,
  onToggleFocusClock,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const isLight = resolvedTheme === 'light';
  const ThemeIcon =
    theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Sun : Moon;

  // Close profile menu on outside click or Escape
  useEffect(() => {
    if (!profileOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [profileOpen]);

  // Close mobile menu on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  return (
    <div
      className={`ultron-auth-workspace relative min-h-screen transition-colors duration-300 ${
        isLight ? 'bg-[#f3f3f6] text-[#16161c]' : 'bg-[#050507] text-[#dddddd]'
      }`}
    >
      {/* Authenticated-only Motion-Research Particle Field */}
      <AppMotionBackdrop resolvedTheme={resolvedTheme} />

      {/* Slim Technical Glass Navigation Bar */}
      <header className="sticky top-0 z-30 mx-auto w-full max-w-[1440px] px-4 pt-3.5 sm:px-6 lg:px-8">
        <div
          className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 backdrop-blur-xl ${
            isLight
              ? 'border-black/15 bg-white/80 text-[#16161c] shadow-sm'
              : 'border-[#2a2a2a] bg-[#09090d]/82 text-[#dddddd] shadow-[inset_0_1px_0_rgba(215,200,255,0.06),0_12px_32px_rgba(0,0,0,0.5)]'
          }`}
        >
          {/* Left: Technical ULTRON Branding */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectTab('command-center')}
              title="ULTRON Home"
              aria-label="ULTRON Home"
              className={`group flex items-center gap-2.5 rounded-[4px] border px-2.5 py-1.5 transition focus:outline-none ${
                isLight
                  ? 'border-black/15 bg-white text-[#16161c] hover:border-[#734ce0]'
                  : 'border-[#2a2a2a] bg-[#0e0e14] text-[#dddddd] hover:border-[#aa88ff]/60'
              }`}
            >
              <span className="relative flex h-5 w-5 items-center justify-center">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 text-[#aa88ff]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  aria-hidden="true"
                >
                  <polygon points="12 2.5 20.5 7.2 20.5 16.8 12 21.5 3.5 16.8 3.5 7.2" />
                  <circle cx="12" cy="12" r="2.6" fill="currentColor" />
                </svg>
                <span
                  aria-hidden="true"
                  className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ${
                    ultronState === 'error'
                      ? 'bg-rose-400'
                      : ultronState === 'thinking'
                        ? 'bg-[#d7c8ff] animate-pulse'
                        : ultronState === 'speaking' || ultronState === 'listening'
                          ? 'bg-[#aa88ff] animate-pulse'
                          : 'bg-[#aa88ff]'
                  }`}
                />
              </span>
              <span className="font-mono text-xs font-semibold tracking-[0.18em]">
                ULTRON
              </span>
            </button>
          </div>

          {/* Center: Centered Research Navigation Tabs (Desktop) */}
          <nav
            aria-label="Application Navigation"
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center rounded-[4px] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition focus:outline-none ${
                    active
                      ? isLight
                        ? 'bg-[#aa88ff]/15 font-semibold text-[#16161c]'
                        : 'bg-[#aa88ff]/12 font-semibold text-[#d7c8ff]'
                      : isLight
                        ? 'text-neutral-600 hover:bg-black/5 hover:text-[#16161c]'
                        : 'text-[#8a8a8a] hover:bg-white/[0.04] hover:text-[#dddddd]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <span>{item.label}</span>
                    {item.id === 'tasks' && openTasksCount > 0 && (
                      <span
                        className={`rounded-[3px] px-1.5 py-0.2 font-mono text-[10px] ${
                          active
                            ? 'bg-[#aa88ff] text-[#050507] font-semibold'
                            : isLight
                              ? 'bg-black/10 text-[#16161c]'
                              : 'bg-white/10 text-[#dddddd]'
                        }`}
                      >
                        {openTasksCount}
                      </span>
                    )}
                  </span>

                  {/* Subtle Lavender Marker */}
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex items-center gap-0.5 transition-opacity duration-200 ${
                      active ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <span className="h-[2px] w-1 rounded-full bg-[#aa88ff]" />
                    <span className="h-[2px] w-3 rounded-full bg-[#d7c8ff]" />
                    <span className="h-[2px] w-1 rounded-full bg-[#aa88ff]" />
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right: Focus Timer + Theme / Voice / Profile Controls (Desktop) */}
          <div className="hidden items-center gap-2 lg:flex">
            {(focusClock.running ||
              focusClock.alarmTriggered ||
              focusClock.stopwatchSeconds > 0 ||
              (focusClock.mode === 'pomodoro' && focusClock.remainingSeconds < 25 * 60)) && (
              <div
                className={`inline-flex h-8 items-center gap-2 rounded-[4px] border px-2.5 font-mono text-[11px] ${
                  isLight
                    ? 'border-[#734ce0]/45 bg-[#aa88ff]/10 text-[#16161c]'
                    : 'border-[#aa88ff]/40 bg-[#aa88ff]/10 text-[#d7c8ff]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTab('google-apps')}
                  className="inline-flex items-center gap-1.5 hover:text-[#aa88ff]"
                  title="Open ULTRON Focus Clock"
                >
                  <Timer className="h-3.5 w-3.5 text-[#aa88ff]" />
                  <span>
                    {focusClock.mode === 'alarm'
                      ? focusClock.alarmTime
                      : focusClock.mode === 'stopwatch'
                        ? formatClockDisplay(focusClock.stopwatchSeconds)
                        : formatClockDisplay(focusClock.remainingSeconds)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleFocusClock}
                  aria-label={focusClock.running ? 'Pause timer' : 'Resume timer'}
                  className="rounded-[3px] bg-white/10 p-0.5 hover:bg-white/20"
                >
                  {focusClock.running ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onCycleTheme}
              title={`Theme: ${theme} (click to switch)`}
              aria-label={`Theme: ${theme}`}
              className="axon-chip inline-flex h-8 items-center gap-1.5 px-2.5 font-mono text-[11px] uppercase tracking-wider"
            >
              <ThemeIcon className="h-3.5 w-3.5 text-[#aa88ff]" />
              <span>{theme}</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoice}
              title={voiceEnabled ? 'Mute voice output' : 'Enable voice output'}
              aria-label={voiceEnabled ? 'Voice On' : 'Voice Off'}
              className="axon-chip inline-flex h-8 items-center gap-1.5 px-2.5 font-mono text-[11px] uppercase tracking-wider"
            >
              {voiceEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#aa88ff]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#8a8a8a]" />
              )}
              <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
            </button>

            {/* User Profile Avatar & Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-expanded={profileOpen}
                aria-label="User profile menu"
                className="axon-chip flex h-8 items-center gap-2 pl-1.5 pr-2.5 font-mono text-[11px]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    className="h-5 w-5 rounded-[3px] object-cover ring-1 ring-[#aa88ff]/40"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-[3px] bg-[#aa88ff]/25 text-[10px] font-semibold text-[#d7c8ff]">
                    {user.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="max-w-[92px] truncate">{user.displayName}</span>
              </button>

              {profileOpen && (
                <div className="glass-panel absolute right-0 mt-2 w-60 rounded-md p-2 shadow-2xl">
                  <div className="border-b border-black/10 px-2.5 py-2 dark:border-[#2a2a2a]">
                    <div className="truncate font-mono text-xs font-semibold text-[#16161c] dark:text-[#dddddd]">
                      {user.displayName}
                    </div>
                    <div className="truncate font-mono text-[10px] text-[#5a5a66] dark:text-[#8a8a8a]">
                      {user.email}
                    </div>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenLandingHome();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[4px] px-2.5 py-2 font-mono text-[11px] uppercase tracking-wider text-neutral-700 transition hover:bg-black/5 dark:text-[#dddddd] dark:hover:bg-white/[0.06]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#aa88ff]" />
                      <span>Welcome Screen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSelectTab('settings');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[4px] px-2.5 py-2 font-mono text-[11px] uppercase tracking-wider text-neutral-700 transition hover:bg-black/5 dark:text-[#dddddd] dark:hover:bg-white/[0.06]"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#8a8a8a]" />
                      <span>Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[4px] px-2.5 py-2 font-mono text-[11px] uppercase tracking-wider text-rose-700 transition hover:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-400/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Mobile Right: Theme Toggle + Hamburger */}
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={onCycleTheme}
              title={`Theme: ${theme}`}
              aria-label={`Switch theme (current: ${theme})`}
              className="axon-chip flex h-9 w-9 items-center justify-center"
            >
              <ThemeIcon className="h-4 w-4 text-[#aa88ff]" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-expanded={mobileMenuOpen}
              aria-label="Open navigation menu"
              className="axon-btn-primary flex h-9 w-9 items-center justify-center"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Full-Screen Frosted Technical Navigation Sheet */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className={`fixed inset-0 z-50 flex flex-col justify-between p-6 backdrop-blur-2xl lg:hidden ${
            isLight
              ? 'bg-[#f3f3f6]/96 text-[#16161c]'
              : 'bg-[#050507]/95 text-[#dddddd]'
          }`}
        >
          <div className="flex items-center justify-between border-b border-black/10 pb-4 dark:border-[#2a2a2a]">
            <div className="flex items-center gap-3">
              <span className="axon-btn-primary flex h-9 w-9 items-center justify-center font-mono text-xs font-bold">
                U
              </span>
              <div>
                <div className="font-mono text-sm font-semibold tracking-[0.18em]">
                  ULTRON
                </div>
                <div className="font-mono text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
                  {user.displayName}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="axon-chip flex h-9 w-9 items-center justify-center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="flex flex-col gap-2 py-6" aria-label="Mobile Routes">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-between rounded-[6px] border px-4 py-3 text-left font-mono text-xs uppercase tracking-[0.14em] transition ${
                    active
                      ? 'border-[#aa88ff] bg-[#aa88ff]/15 font-semibold text-[#4f2db3] dark:text-[#d7c8ff]'
                      : isLight
                        ? 'border-black/12 bg-white/80 text-neutral-800'
                        : 'border-[#2a2a2a] bg-[#0b0b10]/80 text-[#dddddd]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'tasks' && openTasksCount > 0 && (
                    <span
                      className={`rounded-[3px] px-2 py-0.5 font-mono text-[11px] ${
                        active
                          ? 'bg-[#aa88ff] text-[#050507]'
                          : isLight
                            ? 'bg-black/10 text-[#16161c]'
                            : 'bg-white/10 text-[#dddddd]'
                      }`}
                    >
                      {openTasksCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-3 border-t border-black/10 pt-4 dark:border-[#2a2a2a]">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleVoice}
                className="axon-chip flex flex-1 items-center justify-center gap-2 px-4 py-3 font-mono text-xs uppercase tracking-wider"
              >
                {voiceEnabled ? (
                  <Volume2 className="h-4 w-4 text-[#aa88ff]" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#8a8a8a]" />
                )}
                <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenLandingHome();
                }}
                className="axon-chip flex flex-1 items-center justify-center gap-2 px-4 py-3 font-mono text-xs uppercase tracking-wider"
              >
                <Sparkles className="h-4 w-4 text-[#aa88ff]" />
                <span>Welcome</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-[6px] border border-rose-400/35 bg-rose-500/12 px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-200"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Page Content */}
      <main className="relative z-10 px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <div className="animate-app-enter mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
};
