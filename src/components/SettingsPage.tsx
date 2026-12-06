import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogOut,
  Mic,
  Monitor,
  Moon,
  Palette,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Sun,
  Trash2,
  User,
  Volume2,
} from 'lucide-react';
import type {
  ApiStatus,
  AuthUserProfile,
  ServiceConnectionState,
  ThemePreference,
  UltronSettings,
} from '../types/ultron';
import type { MicPermissionStatus } from '../hooks/useVoiceAssistant';

interface SettingsPageProps {
  user: AuthUserProfile;
  settings: UltronSettings;
  apiStatus: ApiStatus;
  isVerifyingConnections: boolean;
  firebaseConfigured: boolean;
  firestoreSyncError: string | null;
  micPermission: MicPermissionStatus;
  speechSupported: boolean;
  isSpeaking: boolean;
  lastVoiceError: string | null;
  onUpdateSettings: (partial: Partial<UltronSettings>) => void;
  onRetryConnections: () => void;
  onRequestMic: () => void;
  onTestVoice: () => Promise<void>;
  onStopSpeaking: () => void;
  onClearChat: () => void;
  onResetSampleTasks: () => void;
  onSignOut: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  user,
  settings,
  apiStatus,
  isVerifyingConnections,
  firebaseConfigured,
  firestoreSyncError,
  micPermission,
  speechSupported,
  isSpeaking,
  lastVoiceError,
  onUpdateSettings,
  onRetryConnections,
  onRequestMic,
  onTestVoice,
  onStopSpeaking,
  onClearChat,
  onResetSampleTasks,
  onSignOut,
}) => {
  const [isTestingVoice, setIsTestingVoice] = useState(false);

  const themeChoices: Array<{
    id: ThemePreference;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dark', label: 'Dark Mode', desc: 'Particle field & obsidian glass', icon: Moon },
    { id: 'light', label: 'Light Mode', desc: 'Crisp lab grid & dark ink', icon: Sun },
    { id: 'system', label: 'System Default', desc: 'Follow OS preference', icon: Monitor },
  ];

  const handleTestVoiceClick = async () => {
    setIsTestingVoice(true);
    try {
      await onTestVoice();
    } finally {
      setIsTestingVoice(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-pixel text-3xl text-[#16161c] dark:text-[#dddddd]">
          Settings
        </h1>
        <p className="mt-1.5 font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
          Manage your Google profile, theme appearance, voice controls, and connected AI services.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Profile Section */}
        <section className="glass-panel rounded-md p-6 space-y-5">
          <h2 className="flex items-center gap-2 border-b border-black/10 pb-2.5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#734ce0] dark:border-[#2a2a2a] dark:text-[#d7c8ff]">
            <User className="h-4 w-4 text-[#aa88ff]" />
            Profile
          </h2>

          <div className="flex flex-col gap-4 rounded-[4px] border border-black/10 bg-white/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#2a2a2a] dark:bg-white/[0.03]">
            <div className="flex min-w-0 items-center gap-3.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  className="h-12 w-12 shrink-0 rounded-[4px] border border-[#aa88ff]/35 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] border border-[#2a2a2a] bg-[#aa88ff]/15 font-mono text-base font-semibold text-[#16161c] dark:text-[#d7c8ff]">
                  {user.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[#16161c] dark:text-[#dddddd]">
                  {user.displayName}
                </div>
                <div className="truncate font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
                  {user.email}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex shrink-0 items-center gap-2 rounded-[4px] border border-rose-400/45 bg-rose-500/12 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-800 transition hover:bg-rose-500/20 dark:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#5a5a66] dark:text-[#8a8a8a]">
              Preferred Assistant Greeting Name
            </label>
            <input
              type="text"
              value={settings.userName}
              maxLength={40}
              onChange={(e) => onUpdateSettings({ userName: e.target.value })}
              placeholder="How ULTRON addresses you"
              className="w-full rounded-[4px] border border-black/15 bg-white/80 px-3.5 py-2 text-sm text-[#16161c] focus:outline-none dark:border-[#2a2a2a] dark:bg-[#08080c] dark:text-[#dddddd]"
            />
          </div>
        </section>

        {/* 2. Appearance Section */}
        <section className="glass-panel rounded-md p-6 space-y-5">
          <h2 className="flex items-center gap-2 border-b border-black/10 pb-2.5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#734ce0] dark:border-[#2a2a2a] dark:text-[#d7c8ff]">
            <Palette className="h-4 w-4 text-[#aa88ff]" />
            Appearance
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {themeChoices.map((choice) => {
              const Icon = choice.icon;
              const active = settings.theme === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: choice.id })}
                  className={`flex flex-col items-start gap-2 rounded-[4px] border p-3.5 text-left transition ${
                    active
                      ? 'border-[#aa88ff] bg-[#aa88ff]/15 text-[#16161c] dark:text-[#d7c8ff]'
                      : 'border-black/12 bg-white/60 text-neutral-700 hover:bg-white/85 dark:border-[#2a2a2a] dark:bg-white/[0.03] dark:text-[#8a8a8a] dark:hover:text-[#dddddd]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#aa88ff]' : ''}`} />
                  <div>
                    <div className="font-mono text-xs font-semibold">{choice.label}</div>
                    <div className="mt-0.5 text-[11px] opacity-75">{choice.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Voice Section */}
        <section className="glass-panel rounded-md p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-2.5 dark:border-[#2a2a2a]">
            <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#734ce0] dark:text-[#d7c8ff]">
              <Volume2 className="h-4 w-4 text-[#aa88ff]" />
              Voice
            </h2>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isTestingVoice}
                onClick={() => void handleTestVoiceClick()}
                className="axon-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider disabled:opacity-50"
              >
                {isTestingVoice ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                Test Voice
              </button>

              <button
                type="button"
                onClick={onStopSpeaking}
                disabled={!isSpeaking}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-rose-400/45 bg-rose-500/12 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-800 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-200"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop Voice
              </button>
            </div>
          </div>

          {lastVoiceError && (
            <div className="flex items-start gap-2 rounded-[4px] border border-rose-400/45 bg-rose-500/12 p-3 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{lastVoiceError}</span>
            </div>
          )}

          <div className="flex items-center justify-between rounded-[4px] border border-black/10 bg-white/60 p-3.5 dark:border-[#2a2a2a] dark:bg-white/[0.03]">
            <div>
              <div className="text-sm font-medium text-[#16161c] dark:text-[#dddddd]">
                Voice Output
              </div>
              <div className="font-mono text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
                ElevenLabs status:{' '}
                <strong className="uppercase text-[#734ce0] dark:text-[#d7c8ff]">
                  {apiStatus.elevenLabsState}
                </strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })}
              className={`rounded-[4px] px-4 py-1.5 font-mono text-xs font-semibold transition ${
                settings.voiceEnabled
                  ? 'axon-btn-primary'
                  : 'axon-chip text-[#8a8a8a]'
              }`}
            >
              {settings.voiceEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="rounded-[4px] border border-black/10 bg-white/60 p-3.5 dark:border-[#2a2a2a] dark:bg-white/[0.03]">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#5a5a66] dark:text-[#8a8a8a]">
              <span>Voice Volume</span>
              <span className="text-[#16161c] dark:text-[#d7c8ff]">
                {Math.round(settings.voiceVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.voiceVolume * 100)}
              onChange={(e) =>
                onUpdateSettings({ voiceVolume: Number(e.target.value) / 100 })
              }
              className="w-full cursor-pointer accent-[#aa88ff]"
              aria-label="Voice output volume"
            />
          </div>

          <div className="space-y-2.5">
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5a5a66] dark:text-[#8a8a8a]">
              Microphone Mode
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ microphoneMode: 'wake-word' })}
                className={`flex items-start gap-2.5 rounded-[4px] border p-3 text-left transition ${
                  settings.microphoneMode === 'wake-word'
                    ? 'border-[#aa88ff] bg-[#aa88ff]/15 text-[#16161c] dark:text-[#d7c8ff]'
                    : 'border-black/12 bg-white/60 text-neutral-700 dark:border-[#2a2a2a] dark:bg-white/[0.03] dark:text-[#8a8a8a]'
                }`}
              >
                <Radio className="mt-0.5 h-4 w-4 shrink-0 text-[#aa88ff]" />
                <div>
                  <div className="font-mono text-xs font-semibold">Wake Word ("Hey Ultron")</div>
                  <div className="mt-0.5 text-[11px] opacity-75">
                    Passive trigger + Push-to-Talk
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ microphoneMode: 'push-to-talk' })}
                className={`flex items-start gap-2.5 rounded-[4px] border p-3 text-left transition ${
                  settings.microphoneMode === 'push-to-talk'
                    ? 'border-[#aa88ff] bg-[#aa88ff]/15 text-[#16161c] dark:text-[#d7c8ff]'
                    : 'border-black/12 bg-white/60 text-neutral-700 dark:border-[#2a2a2a] dark:bg-white/[0.03] dark:text-[#8a8a8a]'
                }`}
              >
                <Mic className="mt-0.5 h-4 w-4 shrink-0 text-[#aa88ff]" />
                <div>
                  <div className="font-mono text-xs font-semibold">Push-to-Talk Only</div>
                  <div className="mt-0.5 text-[11px] opacity-75">
                    Listen only when pressed
                  </div>
                </div>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 font-mono text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
              <span>
                Browser Mic Status:{' '}
                <strong className="uppercase text-[#16161c] dark:text-[#dddddd]">
                  {speechSupported ? micPermission : 'Unsupported'}
                </strong>
              </span>
              {speechSupported && (
                <button
                  type="button"
                  onClick={onRequestMic}
                  className="text-[#734ce0] underline dark:text-[#d7c8ff]"
                >
                  Check Mic Permission
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 4. AI Services & Data Management */}
        <section className="space-y-6">
          <div className="glass-panel rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-black/10 pb-2.5 dark:border-[#2a2a2a]">
              <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#734ce0] dark:text-[#d7c8ff]">
                <ShieldCheck className="h-4 w-4 text-[#aa88ff]" />
                AI Services
              </h2>
              <button
                type="button"
                disabled={isVerifyingConnections}
                onClick={onRetryConnections}
                className="axon-chip inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#aa88ff] ${isVerifyingConnections ? 'animate-spin' : ''}`}
                />
                {isVerifyingConnections ? 'Checking...' : 'Retry Connection'}
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <ServiceStatusRow
                label="Groq AI + Web Search"
                state={apiStatus.geminiState}
                detail={apiStatus.geminiMessage}
              />
              <ServiceStatusRow
                label="ElevenLabs Voice"
                state={apiStatus.elevenLabsState}
                detail={apiStatus.elevenLabsMessage}
              />
              <ServiceStatusRow
                label="Firebase Auth & Firestore"
                state={
                  !firebaseConfigured
                    ? 'unconfigured'
                    : firestoreSyncError
                      ? 'error'
                      : 'connected'
                }
                detail={
                  firestoreSyncError ||
                  (firebaseConfigured
                    ? 'Authenticated session & Firestore sync active.'
                    : 'VITE_FIREBASE_* variables not configured.')
                }
              />
              <ServiceStatusRow
                label="Backend API Server"
                state={apiStatus.serverHealthy ? 'connected' : 'error'}
                detail={
                  apiStatus.serverHealthy
                    ? 'Express server responding on /api/health.'
                    : 'Unable to reach backend server on port 3001.'
                }
              />
            </div>
          </div>

          <div className="glass-panel rounded-md p-6 space-y-4">
            <h2 className="border-b border-black/10 pb-2.5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#734ce0] dark:border-[#2a2a2a] dark:text-[#d7c8ff]">
              Workspace Data
            </h2>
            <p className="text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
              Your tasks, schedule blocks, preferences, and conversations sync to Firestore with `localStorage` offline caching.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onClearChat}
                className="axon-chip inline-flex items-center gap-2 px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider hover:border-rose-400/50 hover:text-rose-500 dark:hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Chat History
              </button>
              <button
                type="button"
                onClick={onResetSampleTasks}
                className="axon-chip inline-flex items-center gap-2 px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#aa88ff]" />
                Add Sample Tasks
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

const STATE_LABEL: Record<ServiceConnectionState, string> = {
  connected: 'Connected',
  configured: 'Configured',
  error: 'Error',
  unconfigured: 'Not Configured',
};

const ServiceStatusRow: React.FC<{
  label: string;
  state: ServiceConnectionState;
  detail: string;
}> = ({ label, state, detail }) => {
  const colorClass =
    state === 'connected'
      ? 'text-[#734ce0] dark:text-[#d7c8ff]'
      : state === 'configured' || state === 'unconfigured'
        ? 'text-[#5a5a66] dark:text-[#8a8a8a]'
        : 'text-rose-700 dark:text-rose-300';

  const Icon =
    state === 'connected' || state === 'configured'
      ? CheckCircle2
      : state === 'error'
        ? AlertCircle
        : AlertTriangle;

  return (
    <div className="rounded-[4px] border border-black/10 bg-white/60 px-3.5 py-2.5 dark:border-[#2a2a2a] dark:bg-white/[0.03]">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs font-medium text-[#16161c] dark:text-[#dddddd]">
          {label}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${colorClass}`}
        >
          <Icon className="h-3.5 w-3.5" />
          {STATE_LABEL[state]}
        </span>
      </div>
      <div className="mt-1 text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
        {detail}
      </div>
    </div>
  );
};
