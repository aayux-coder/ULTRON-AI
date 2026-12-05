import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mic,
  MicOff,
  Radio,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ApiStatus,
  ChatMessage,
  MicrophoneMode,
  NavTab,
  ScheduleBlock,
  UltronState,
  UltronTask,
} from '../types/ultron';
import {
  formatFriendlyDate,
  formatHeaderDate,
  formatTime12h,
  getGreeting,
  getNextBestAction,
  getTodayIso,
  getWeeklyCompletionPercent,
  sortByDeadline,
} from '../utils/taskHelpers';
import { getBlocksForDate } from '../utils/scheduleHelpers';
import { HolographicOrb } from './HolographicOrb';
import type { MicPermissionStatus } from '../hooks/useVoiceAssistant';

interface CommandCenterPageProps {
  userName: string;
  tasks: UltronTask[];
  scheduleBlocks: ScheduleBlock[];
  ultronState: UltronState;
  audioLevel: number;
  resolvedTheme: 'dark' | 'light';
  apiStatus: ApiStatus;
  latestReply: ChatMessage | null;
  voiceEnabled: boolean;
  isSpeaking: boolean;
  hasReplayableAudio: boolean;
  microphoneMode: MicrophoneMode;
  micPermission: MicPermissionStatus;
  speechSupported: boolean;
  wakeArmed: boolean;
  isCapturingCommand: boolean;
  interimTranscript: string;
  wakeStatusText: string;
  onToggleWake: () => void;
  onPushToTalk: () => void;
  onToggleVoice: () => void;
  onStopSpeaking: () => void;
  onReplayLast: () => void;
  onSendCommand: (text: string) => void;
  onCompleteTask: (id: string) => void;
  onNavigate: (tab: NavTab) => void;
  onGenerateAiPlan: () => void;
}

const PRIORITY_BADGE: Record<string, string> = {
  urgent:
    'border-rose-400/45 bg-rose-500/12 text-rose-800 dark:border-rose-400/40 dark:text-rose-200',
  high: 'border-amber-400/45 bg-amber-500/12 text-amber-800 dark:border-amber-300/40 dark:text-amber-200',
  medium:
    'border-[#aa88ff]/45 bg-[#aa88ff]/12 text-[#4f2db3] dark:border-[#aa88ff]/40 dark:text-[#d7c8ff]',
  low: 'border-black/15 bg-black/5 text-neutral-700 dark:border-[#2a2a2a] dark:bg-white/[0.04] dark:text-[#8a8a8a]',
};

export const CommandCenterPage: React.FC<CommandCenterPageProps> = ({
  userName,
  tasks,
  scheduleBlocks,
  ultronState,
  audioLevel,
  resolvedTheme,
  apiStatus,
  latestReply,
  voiceEnabled,
  isSpeaking,
  hasReplayableAudio,
  microphoneMode,
  micPermission,
  speechSupported,
  wakeArmed,
  isCapturingCommand,
  interimTranscript,
  wakeStatusText,
  onToggleWake,
  onPushToTalk,
  onToggleVoice,
  onStopSpeaking,
  onReplayLast,
  onSendCommand,
  onCompleteTask,
  onNavigate,
  onGenerateAiPlan,
}) => {
  const [quickInput, setQuickInput] = useState('');

  const todayIso = getTodayIso();
  const openTasks = tasks.filter((t) => !t.completed);
  const dueTodayTasks = openTasks.filter((t) => t.dueDate === todayIso);
  const weeklyPct = getWeeklyCompletionPercent(tasks);
  const nextBestAction = getNextBestAction(tasks);
  const upcomingDeadlines = [...openTasks]
    .filter((t) => t.dueDate !== null)
    .sort(sortByDeadline)
    .slice(0, 4);
  const todaysSchedule = getBlocksForDate(scheduleBlocks, todayIso);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    onSendCommand(trimmed);
    setQuickInput('');
  };

  return (
    <div className="space-y-10 pb-8">
      {/* Top Research Telemetry Header */}
      <section className="flex flex-col gap-5 pt-2 sm:pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5 rounded-[4px] border border-black/15 bg-white/80 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#16161c] backdrop-blur-md dark:border-[#2a2a2a] dark:bg-[#0a0a0e]/85 dark:text-[#dddddd]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#aa88ff] shadow-[0_0_8px_rgba(170,136,255,0.85)]" />
            <span>ULTRON CORE • ONLINE</span>
            {apiStatus.demoMode && (
              <span className="text-[#734ce0] dark:text-[#d7c8ff]">• DEMO</span>
            )}
          </div>

          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#5a5a66] dark:text-[#8a8a8a]">
            {formatHeaderDate()} • {getGreeting(userName)}
          </div>
        </div>

        <div className="max-w-3xl">
          <h1 className="font-pixel text-4xl leading-[1.06] tracking-tight text-[#16161c] dark:text-white sm:text-5xl md:text-6xl">
            <span className="block">Intelligence</span>
            <span className="mt-1 block text-[#4f2db3] dark:text-[#d7c8ff]">
              Designed For Your Day
            </span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#444450] dark:text-[#8a8a8a] sm:text-base">
            Your personal AI command center for tasks, schedules, voice
            interaction, and focused daily planning.
          </p>
        </div>
      </section>

      {/* Main Workspace: Purple 3D Particle Hologram (Left) + Briefing & Console Composer (Right) */}
      <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Purple 3D Particle Hologram Column */}
        <div className="flex flex-col items-center justify-center lg:col-span-5">
          <HolographicOrb
            state={ultronState}
            audioLevel={audioLevel}
            resolvedTheme={resolvedTheme}
            appearance="violet-field"
            onCoreClick={onPushToTalk}
          />

          {/* Compact Technical Voice Controls */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onPushToTalk}
              className={`inline-flex items-center gap-2 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider transition focus:outline-none ${
                isCapturingCommand
                  ? 'rounded-[6px] border border-rose-400/60 bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.3)]'
                  : 'axon-btn-primary'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {isCapturingCommand ? 'Listening... Stop' : 'Push-to-Talk'}
            </button>

            {microphoneMode === 'wake-word' && (
              <button
                type="button"
                onClick={onToggleWake}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-2 font-mono text-[11px] uppercase tracking-wider transition focus:outline-none ${
                  wakeArmed
                    ? 'border-[#aa88ff] bg-[#aa88ff]/15 text-[#4f2db3] dark:text-[#d7c8ff]'
                    : 'axon-chip'
                }`}
              >
                <Radio
                  className={`h-3.5 w-3.5 ${
                    wakeArmed ? 'animate-pulse text-[#aa88ff]' : ''
                  }`}
                />
                {wakeArmed ? '"Hey Ultron" Armed' : 'Wake Word'}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleVoice}
              className="axon-chip inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[11px] uppercase tracking-wider"
            >
              {voiceEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#aa88ff]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#8a8a8a]" />
              )}
              {voiceEnabled ? 'Voice On' : 'Voice Off'}
            </button>

            {isSpeaking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-rose-400/50 bg-rose-500/15 px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-200"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </button>
            )}

            {!isSpeaking && hasReplayableAudio && (
              <button
                type="button"
                onClick={onReplayLast}
                className="axon-chip inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[11px] uppercase tracking-wider"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#aa88ff]" />
                Replay
              </button>
            )}
          </div>

          <div className="mt-2.5 text-center font-mono text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
            {interimTranscript ? (
              <span className="text-[#4f2db3] dark:text-[#d7c8ff]">
                “{interimTranscript}”
              </span>
            ) : (
              wakeStatusText
            )}
          </div>
        </div>

        {/* Briefing & Research-Console Composer Column */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          {(micPermission === 'denied' || !speechSupported) && (
            <div className="glass-panel flex items-start gap-3 rounded-md p-3.5 text-xs">
              <MicOff className="mt-0.5 h-4 w-4 shrink-0 text-[#aa88ff]" />
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider">
                  {!speechSupported
                    ? 'Voice Recognition Unavailable in This Browser'
                    : 'Microphone Permission Denied'}
                </div>
                <p className="mt-0.5 text-[#5a5a66] dark:text-[#8a8a8a]">
                  {!speechSupported
                    ? 'Use the command input below or open Chat to interact via text.'
                    : 'Allow microphone access in your browser settings for voice commands, or type below.'}
                </p>
              </div>
            </div>
          )}

          {/* Assistant Briefing Panel */}
          <div className="glass-panel rounded-md p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-black/10 pb-3 dark:border-[#2a2a2a]">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#734ce0] dark:text-[#aa88ff]">
                ULTRON BRIEFING // STREAM
              </span>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="inline-flex items-center gap-1 rounded-[4px] px-2 py-1 font-mono text-[11px] uppercase tracking-wider text-[#5a5a66] transition hover:text-[#16161c] dark:text-[#8a8a8a] dark:hover:text-[#d7c8ff]"
              >
                <span>Open Chat</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-3.5 text-sm leading-relaxed text-[#16161c] dark:text-[#dddddd]">
              {ultronState === 'thinking'
                ? 'Analyzing your request and checking task telemetry...'
                : latestReply
                  ? latestReply.content
                  : `Systems nominal, ${userName}. Say "Hey Ultron, plan my day" or enter a directive below.`}
            </p>

            {latestReply?.sources && latestReply.sources.length > 0 && (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {latestReply.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="axon-chip inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px]"
                  >
                    <span className="max-w-[180px] truncate">{src.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Research-Console Command Input */}
          <form onSubmit={handleQuickSubmit} className="space-y-3">
            <div className="axon-composer flex items-center gap-2 p-2 pl-4">
              <span className="font-mono text-xs text-[#aa88ff]" aria-hidden="true">
                &gt;_
              </span>
              <input
                type="text"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder='Ask ULTRON anything or say "Remind me to submit my project Friday at 5 PM"'
                className="w-full bg-transparent py-2 font-mono text-xs text-[#16161c] placeholder:text-[#8a8a8a] focus:outline-none dark:text-[#dddddd] dark:placeholder:text-[#8a8a8a] sm:text-sm"
              />
              <button
                type="submit"
                disabled={!quickInput.trim() || ultronState === 'thinking'}
                className="axon-btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                'Plan my day',
                'What is on my task list?',
                'Remind me to review notes tomorrow at 4 PM',
                'Search the web for AI project ideas',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onSendCommand(chip)}
                  className="axon-chip px-2.5 py-1.5 font-mono text-[10px] tracking-wide"
                >
                  {chip}
                </button>
              ))}
            </div>
          </form>
        </div>
      </section>

      {/* Four Compact Telemetry Metrics */}
      <section className="grid grid-cols-1 gap-4 border-t border-black/10 pt-6 dark:border-[#2a2a2a] sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-panel rounded-md p-4">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#5a5a66] dark:text-[#8a8a8a]">
            <span>Next Best Action</span>
            <span className="text-[#aa88ff]">✦</span>
          </div>
          {nextBestAction ? (
            <div className="mt-2.5">
              <div className="line-clamp-1 text-sm font-semibold text-[#16161c] dark:text-[#dddddd]">
                {nextBestAction.title}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span
                  className={`rounded-[3px] border px-2 py-0.5 font-mono text-[10px] font-medium uppercase ${
                    PRIORITY_BADGE[nextBestAction.priority]
                  }`}
                >
                  {nextBestAction.priority}
                </span>
                <button
                  type="button"
                  onClick={() => onCompleteTask(nextBestAction.id)}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-[#734ce0] hover:underline dark:text-[#d7c8ff]"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Done
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-2.5 font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
              Queue clear.
            </p>
          )}
        </div>

        <div className="glass-panel rounded-md p-4">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#5a5a66] dark:text-[#8a8a8a]">
            <span>Open Tasks</span>
            <span className="text-[#aa88ff]">◉</span>
          </div>
          <div className="font-mono mt-2 text-3xl font-semibold text-[#16161c] dark:text-[#dddddd]">
            {openTasks.length}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
            Active items in workspace
          </p>
        </div>

        <div className="glass-panel rounded-md p-4">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#5a5a66] dark:text-[#8a8a8a]">
            <span>Due Today</span>
            <span className="text-[#8a8a8a]">◷</span>
          </div>
          <div className="font-mono mt-2 text-3xl font-semibold text-[#16161c] dark:text-[#dddddd]">
            {dueTodayTasks.length}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
            {dueTodayTasks.length > 0
              ? 'Scheduled for today’s window'
              : 'No deadlines left today'}
          </p>
        </div>

        <div className="glass-panel rounded-md p-4">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#5a5a66] dark:text-[#8a8a8a]">
            <span>Weekly Completion</span>
            <span className="text-[#aa88ff]">✓</span>
          </div>
          <div className="font-mono mt-2 text-3xl font-semibold text-[#16161c] dark:text-[#dddddd]">
            {weeklyPct}%
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-[2px] bg-gradient-to-r from-[#aa88ff] to-[#d7c8ff] transition-all duration-500"
              style={{ width: `${weeklyPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Compact Upcoming Deadlines & Today's Schedule */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-panel rounded-md p-5">
          <div className="flex items-center justify-between border-b border-black/10 pb-3 dark:border-[#2a2a2a]">
            <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#16161c] dark:text-[#dddddd]">
              <Calendar className="h-4 w-4 text-[#aa88ff]" />
              Upcoming Deadlines
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="font-mono text-[11px] uppercase tracking-wider text-[#734ce0] hover:underline dark:text-[#d7c8ff]"
            >
              View Tasks
            </button>
          </div>

          <div className="mt-4 space-y-2">
            {upcomingDeadlines.length === 0 ? (
              <div className="rounded-[4px] border border-dashed border-black/15 p-5 text-center font-mono text-xs text-[#5a5a66] dark:border-[#2a2a2a] dark:text-[#8a8a8a]">
                No upcoming deadlines scheduled.
              </div>
            ) : (
              upcomingDeadlines.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-[4px] border border-black/10 bg-white/55 px-3.5 py-2.5 dark:border-[#2a2a2a] dark:bg-white/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[#16161c] dark:text-[#dddddd]">
                      {task.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[#5a5a66] dark:text-[#8a8a8a]">
                      <span>{formatFriendlyDate(task.dueDate)}</span>
                      {task.dueTime && <span>• {formatTime12h(task.dueTime)}</span>}
                      <span>• {task.estimatedMinutes}m</span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-[3px] border px-2 py-0.5 font-mono text-[10px] font-medium uppercase ${
                      PRIORITY_BADGE[task.priority]
                    }`}
                  >
                    {task.priority}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-panel rounded-md p-5">
          <div className="flex items-center justify-between border-b border-black/10 pb-3 dark:border-[#2a2a2a]">
            <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#16161c] dark:text-[#dddddd]">
              <Clock className="h-4 w-4 text-[#aa88ff]" />
              Today’s Schedule
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onGenerateAiPlan}
                className="font-mono text-[11px] uppercase tracking-wider text-[#734ce0] hover:underline dark:text-[#d7c8ff]"
              >
                AI Suggest
              </button>
              <button
                type="button"
                onClick={() => onNavigate('plan')}
                className="font-mono text-[11px] uppercase tracking-wider text-[#5a5a66] hover:underline dark:text-[#8a8a8a]"
              >
                Open Planner
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {todaysSchedule.length > 0 ? (
              todaysSchedule.slice(0, 4).map((block) => (
                <div
                  key={block.id}
                  className="flex items-center justify-between gap-3 rounded-[4px] border border-black/10 bg-white/55 px-3.5 py-2.5 dark:border-[#2a2a2a] dark:bg-white/[0.03]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="shrink-0 font-mono text-xs text-[#734ce0] dark:text-[#aa88ff]">
                      {formatTime12h(block.startTime)}
                    </span>
                    <span className="truncate text-sm font-medium text-[#16161c] dark:text-[#dddddd]">
                      {block.title}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-[3px] border border-black/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[#5a5a66] dark:border-[#2a2a2a] dark:text-[#8a8a8a]">
                    {block.source === 'ai' ? 'AI Suggested' : block.category}
                  </span>
                </div>
              ))
            ) : (
              <div className="rounded-[4px] border border-dashed border-black/15 p-5 text-center dark:border-[#2a2a2a]">
                <p className="font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
                  No schedule blocks for today yet.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('plan')}
                  className="axon-btn-primary mt-3 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                >
                  Open Today’s Plan
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
