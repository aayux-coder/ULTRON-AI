import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ApiStatus, ChatMessage, UltronState } from '../types/ultron';
import { formatMessageTime } from '../utils/taskHelpers';
import { HolographicOrb } from './HolographicOrb';

interface ChatPageProps {
  messages: ChatMessage[];
  ultronState: UltronState;
  audioLevel: number;
  resolvedTheme: 'dark' | 'light';
  apiStatus: ApiStatus;
  voiceEnabled: boolean;
  isSpeaking: boolean;
  isCapturingCommand: boolean;
  interimTranscript: string;
  onSendMessage: (text: string, options?: { forceSearch?: boolean }) => void;
  onSpeakMessage: (text: string) => void;
  onStopSpeaking: () => void;
  onToggleVoice: () => void;
  onPushToTalk: () => void;
  onClearChat: () => void;
}

const SUGGESTED_COMMANDS = [
  'Plan my day',
  'Add a task',
  'What should I focus on?',
  'Search the web',
];

export const ChatPage: React.FC<ChatPageProps> = ({
  messages,
  ultronState,
  audioLevel,
  resolvedTheme,
  apiStatus,
  voiceEnabled,
  isSpeaking,
  isCapturingCommand,
  interimTranscript,
  onSendMessage,
  onSpeakMessage,
  onStopSpeaking,
  onToggleVoice,
  onPushToTalk,
  onClearChat,
}) => {
  const [input, setInput] = useState('');
  const [forceSearch, setForceSearch] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, ultronState]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || ultronState === 'thinking') return;
    onSendMessage(trimmed, { forceSearch });
    setInput('');
    setForceSearch(false);
  };

  return (
    <div className="flex h-[calc(100vh-8.5rem)] flex-col gap-4">
      {/* Top Chat Laboratory Console Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-md px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-[6px] border border-black/15 bg-white/70 dark:border-[#2a2a2a] dark:bg-[#08080c]">
            <HolographicOrb
              state={ultronState}
              audioLevel={audioLevel}
              compact
              resolvedTheme={resolvedTheme}
              appearance="violet-field"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-sm font-semibold uppercase tracking-[0.2em] text-[#16161c] dark:text-[#dddddd]">
                ULTRON // CONSOLE CHAT
              </h1>
              {apiStatus.demoMode && (
                <span className="rounded-[3px] border border-[#aa88ff]/45 bg-[#aa88ff]/12 px-2 py-0.5 font-mono text-[10px] uppercase text-[#734ce0] dark:text-[#d7c8ff]">
                  DEMO
                </span>
              )}
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-[#5a5a66] dark:text-[#8a8a8a]">
              {ultronState === 'thinking'
                ? 'Reasoning with context & tools...'
                : isCapturingCommand
                  ? interimTranscript
                    ? `Hearing: "${interimTranscript}"`
                    : 'Listening for your voice command...'
                  : 'Ask questions, manage tasks, plan your day, or search the web.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleVoice}
            className="axon-chip inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider"
          >
            {voiceEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#aa88ff]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#8a8a8a]" />
            )}
            <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-rose-400/50 bg-rose-500/15 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-200"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="axon-chip inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider hover:border-rose-400/50 hover:text-rose-500 dark:hover:text-rose-300"
              title="Clear conversation history"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Messages Glass Area */}
      <div className="glass-panel flex-1 overflow-y-auto rounded-md p-4 sm:p-6">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-4 rounded-md border border-black/15 bg-white/80 p-4 dark:border-[#2a2a2a] dark:bg-[#0d0d13]">
              <Sparkles className="h-6 w-6 text-[#aa88ff]" />
            </div>
            <h2 className="font-mono text-lg font-semibold uppercase tracking-[0.16em] text-[#16161c] dark:text-[#dddddd]">
              Ready For Directive
            </h2>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-[#5a5a66] dark:text-[#8a8a8a] sm:text-sm">
              Speak using the microphone or choose a suggested command below.
              Your conversation history syncs securely to your account.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {SUGGESTED_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => onSendMessage(cmd)}
                  className="axon-chip px-3.5 py-2 font-mono text-[11px]"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-md border px-4 py-3 sm:max-w-[78%] ${
                      isUser
                        ? 'border-[#aa88ff]/40 bg-[#aa88ff]/12 text-[#16161c] backdrop-blur-md dark:border-[#aa88ff]/35 dark:bg-[#aa88ff]/10 dark:text-[#dddddd]'
                        : msg.isError
                          ? 'border-rose-400/45 bg-rose-500/12 text-rose-900 dark:bg-[#130a0f]/90 dark:text-rose-200'
                          : 'border-black/12 bg-white/80 text-[#16161c] backdrop-blur-md dark:border-[#2a2a2a] dark:bg-[#0b0b10]/88 dark:text-[#dddddd]'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-black/10 pb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] dark:border-[#2a2a2a]">
                      <span
                        className={`font-semibold ${
                          isUser
                            ? 'text-[#734ce0] dark:text-[#d7c8ff]'
                            : 'text-[#734ce0] dark:text-[#aa88ff]'
                        }`}
                      >
                        {isUser
                          ? `USR // #${String(idx + 1).padStart(2, '0')}`
                          : `ULTRON // #${String(idx + 1).padStart(2, '0')}`}
                      </span>
                      <span className="text-[#5a5a66] dark:text-[#8a8a8a]">
                        {formatMessageTime(msg.timestamp)}
                      </span>
                    </div>

                    {msg.isError && (
                      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>Connection Notice</span>
                      </div>
                    )}

                    <p className="whitespace-pre-wrap text-sm leading-relaxed">
                      {msg.content}
                    </p>

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {msg.sources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 rounded-[4px] border border-black/12 bg-black/5 px-3 py-2 text-xs transition hover:border-[#aa88ff]/50 dark:border-[#2a2a2a] dark:bg-white/[0.04]"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-[#16161c] dark:text-[#dddddd]">
                                {src.title}
                              </div>
                              <div className="truncate font-mono text-[10px] text-[#5a5a66] dark:text-[#8a8a8a]">
                                {src.domain}
                              </div>
                            </div>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#aa88ff]" />
                          </a>
                        ))}
                      </div>
                    )}

                    {!isUser && !msg.isError && (
                      <div className="mt-2.5 flex items-center justify-between border-t border-black/10 pt-2 dark:border-[#2a2a2a]">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#5a5a66] dark:text-[#8a8a8a]">
                          {msg.isDemo ? 'DEMO ENGINE' : msg.intent?.toUpperCase() || 'VERIFIED'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSpeakMessage(msg.content)}
                          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#734ce0] hover:underline dark:text-[#d7c8ff]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Speak / Replay
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {ultronState === 'thinking' && (
              <div className="flex items-start">
                <div className="rounded-md border border-black/12 bg-white/80 px-4 py-3 dark:border-[#2a2a2a] dark:bg-[#0b0b10]/88">
                  <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#aa88ff]">
                    ULTRON // PROCESSING
                  </div>
                  <div className="flex items-center gap-1.5 py-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#d7c8ff] [animation-delay:-0.25s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#aa88ff] [animation-delay:-0.12s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8a8a8a]" />
                  </div>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Fixed Bottom Research-Console Composer */}
      <div className="space-y-2">
        {messages.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => onSendMessage(cmd)}
                className="axon-chip px-2.5 py-1 font-mono text-[10px]"
              >
                {cmd}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="axon-composer flex items-center gap-2 p-2"
        >
          <button
            type="button"
            onClick={onPushToTalk}
            title="Voice Input (Push-to-Talk)"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border transition ${
              isCapturingCommand
                ? 'border-rose-400 bg-rose-500 text-white animate-pulse'
                : 'axon-chip'
            }`}
          >
            <Mic className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setForceSearch((v) => !v)}
            title="Toggle Web Search grounding for this message"
            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-[4px] border px-3 font-mono text-[11px] uppercase tracking-wider transition ${
              forceSearch
                ? 'border-[#aa88ff] bg-[#aa88ff]/18 text-[#4f2db3] dark:text-[#d7c8ff]'
                : 'axon-chip'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Web</span>
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              forceSearch
                ? 'Ask ULTRON to search the web...'
                : 'Message ULTRON or enter a command...'
            }
            className="w-full bg-transparent px-2 py-2 font-mono text-xs text-[#16161c] placeholder:text-[#8a8a8a] focus:outline-none dark:text-[#dddddd] dark:placeholder:text-[#8a8a8a] sm:text-sm"
          />

          <button
            type="submit"
            disabled={!input.trim() || ultronState === 'thinking'}
            className="axon-btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 px-4 font-mono text-[11px] font-semibold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
