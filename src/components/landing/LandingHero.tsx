import React from 'react';

interface LandingHeroProps {
  isSignedIn: boolean;
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  authError: string | null;
  firebaseConfigured: boolean;
  onSignIn: () => void;
  onEnterCommandCenter: () => void;
  onSeeInAction: () => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({
  isSignedIn,
  isCheckingAuth,
  isSigningIn,
  authError,
  firebaseConfigured,
  onSignIn,
  onEnterCommandCenter,
  onSeeInAction,
}) => {
  return (
    <section className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center px-5 text-center">
      {/* Badge */}
      <div className="animate-landing-enter inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 py-1.5 text-[10px] font-medium tracking-[0.26em] text-neutral-200 backdrop-blur-md">
        <span className="h-1.5 w-1.5 rounded-full bg-white/80" aria-hidden="true" />
        <span>PERSONAL AI INFRASTRUCTURE</span>
      </div>

      {/* Exact Two-Line Headline */}
      <h1 className="animate-landing-enter-1 mt-6 text-4xl font-medium leading-[1.1] tracking-tight text-white sm:text-6xl md:text-[4.25rem]">
        <span className="block">
          Command <em className="font-serif-italic font-normal text-neutral-100">your day</em> with
        </span>
        <span className="mt-1 block">ULTRON intelligence.</span>
      </h1>

      {/* Supporting Text */}
      <p className="animate-landing-enter-2 mt-5 max-w-2xl text-sm font-normal leading-relaxed text-neutral-300 sm:text-base">
        ULTRON listens, plans, and speaks—bringing your tasks, schedules, and
        decisions into one personal command center.
      </p>

      {/* Authentication Errors / Missing Config Notice */}
      {authError && (
        <div
          role="alert"
          className="mt-5 max-w-lg rounded-2xl border border-white/25 bg-black/80 px-4 py-3 text-xs text-neutral-200 backdrop-blur-md"
        >
          {authError}
        </div>
      )}

      {!firebaseConfigured && !authError && !isCheckingAuth && (
        <div className="mt-5 max-w-lg rounded-2xl border border-white/20 bg-black/75 px-4 py-2.5 text-xs text-neutral-300 backdrop-blur-md">
          Configure <code className="font-mono text-white">VITE_FIREBASE_*</code> in{' '}
          <code className="font-mono text-white">.env</code> to enable Google Sign-In.
        </div>
      )}

      {/* Action Buttons */}
      <div className="animate-landing-enter-3 mt-8 flex w-full flex-col items-center justify-center gap-3.5 sm:w-auto sm:flex-row">
        {isCheckingAuth ? (
          <div className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-300 px-7 py-3.5 text-sm font-semibold text-neutral-950 shadow-[0_1px_0_rgba(255,255,255,0.95)_inset,0_12px_36px_rgba(255,255,255,0.16)] sm:w-auto">
            <span>Checking session...</span>
          </div>
        ) : isSignedIn ? (
          <button
            type="button"
            onClick={onEnterCommandCenter}
            className="metallic-pill-shine inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-300 px-7 py-3.5 text-sm font-semibold text-neutral-950 shadow-[0_1px_0_rgba(255,255,255,0.95)_inset,0_12px_36px_rgba(255,255,255,0.16)] transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-white sm:w-auto"
          >
            <span>Activate ULTRON</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onSignIn}
            className="metallic-pill-shine inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-300 px-7 py-3.5 text-sm font-semibold text-neutral-950 shadow-[0_1px_0_rgba(255,255,255,0.95)_inset,0_12px_36px_rgba(255,255,255,0.16)] transition hover:brightness-105 disabled:opacity-65 focus:outline-none focus:ring-2 focus:ring-white sm:w-auto"
          >
            <span>{isSigningIn ? 'Signing in with Google...' : 'Activate ULTRON'}</span>
          </button>
        )}

        <button
          type="button"
          disabled={isCheckingAuth || isSigningIn}
          onClick={onSeeInAction}
          className="metallic-pill-shine inline-flex w-full items-center justify-center rounded-full border border-white/25 bg-white/[0.06] px-7 py-3.5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] backdrop-blur-md transition hover:border-white/45 hover:bg-white/[0.12] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-white/60 sm:w-auto"
        >
          See it in action
        </button>
      </div>
    </section>
  );
};
