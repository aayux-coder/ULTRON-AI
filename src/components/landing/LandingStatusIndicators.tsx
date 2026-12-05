import React from 'react';
import type { ApiStatus, ServiceConnectionState } from '../../types/ultron';

interface LandingStatusIndicatorsProps {
  apiStatus: ApiStatus;
  firebaseConfigured: boolean;
}

function labelForState(state: ServiceConnectionState): string {
  switch (state) {
    case 'connected':
      return 'Connected';
    case 'configured':
      return 'Configured';
    case 'error':
      return 'Attention needed';
    default:
      return 'Demo / Standby';
  }
}

export const LandingStatusIndicators: React.FC<LandingStatusIndicatorsProps> = ({
  apiStatus,
  firebaseConfigured,
}) => {
  const firebaseState: ServiceConnectionState = firebaseConfigured
    ? 'connected'
    : 'unconfigured';

  return (
    <section
      aria-label="Core Services"
      className="relative z-10 mx-auto w-full max-w-4xl px-5 pb-6 sm:px-8 sm:pb-8"
    >
      <div className="animate-landing-enter-3 grid grid-cols-1 gap-4 border-t border-white/15 pt-5 sm:grid-cols-3 sm:gap-6">
        {/* 1. Gemini AI */}
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/[0.05] text-neutral-200">
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M12 3l2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1L12 3z" />
            </svg>
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-white">Gemini AI</span>
              <span className="text-[10px] text-neutral-400">
                • {labelForState(apiStatus.geminiState)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">
              Intelligent reasoning
            </p>
          </div>
        </div>

        {/* 2. ElevenLabs Voice */}
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/[0.05] text-neutral-200">
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M4 12h2M8 8v8M12 5v14M16 8v8M20 12h0" strokeLinecap="round" />
            </svg>
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-white">ElevenLabs Voice</span>
              <span className="text-[10px] text-neutral-400">
                • {labelForState(apiStatus.elevenLabsState)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">
              Natural voice interaction
            </p>
          </div>
        </div>

        {/* 3. Firebase Sync */}
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/[0.05] text-neutral-200">
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M12 3l8 4v5c0 4.8-3.4 8.6-8 9.9-4.6-1.3-8-5.1-8-9.9V7l8-4z" />
              <path d="M9.5 12.5l1.8 1.8 3.4-3.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-white">Firebase Sync</span>
              <span className="text-[10px] text-neutral-400">
                • {firebaseState === 'connected' ? 'Configured' : 'Setup required'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">
              Private workspace storage
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
