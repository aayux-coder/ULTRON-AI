import React, { useRef, useState } from 'react';
import type { ApiStatus, NavTab, ThemePreference } from '../../types/ultron';
import { LandingHeader } from './LandingHeader';
import { LandingHero } from './LandingHero';
import { LandingStatusIndicators } from './LandingStatusIndicators';

const MONOCHROME_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260818_072341_50851634-bbc3-4c33-9acc-7647d4db44aa.mp4';

interface UltronLandingProps {
  isSignedIn: boolean;
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  authError: string | null;
  firebaseConfigured: boolean;
  apiStatus: ApiStatus;
  theme: ThemePreference;
  onCycleTheme: () => void;
  onSignIn: () => void;
  onNavigateApp: (tab: NavTab) => void;
}

export const UltronLanding: React.FC<UltronLandingProps> = ({
  isSignedIn,
  isCheckingAuth,
  isSigningIn,
  authError,
  firebaseConfigured,
  apiStatus,
  theme,
  onCycleTheme,
  onSignIn,
  onNavigateApp,
}) => {
  const [videoFailed, setVideoFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const handleNavigateHome = () => {
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      ref={rootRef}
      className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-black text-white"
    >
      {/* Pure Black Fallback + Flowing Monochrome Video Background */}
      {!videoFailed && (
        <video
          aria-hidden="true"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onError={() => setVideoFailed(true)}
          className="pointer-events-none fixed inset-0 h-full w-full object-cover"
          src={MONOCHROME_VIDEO_URL}
        />
      )}

      {/* Subtle Dark Scrim for Text Contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/50 via-black/30 to-black/80"
      />

      {/* Subtle Film Grain / Noise Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 200 200\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.85\' numOctaves=\'3\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\'/%3E%3C/svg%3E")',
        }}
      />

      {/* Three-Column Header */}
      <LandingHeader
        isSignedIn={isSignedIn}
        isBusyAuth={isCheckingAuth || isSigningIn}
        theme={theme}
        onCycleTheme={onCycleTheme}
        onNavigateHome={handleNavigateHome}
        onNavigateApp={onNavigateApp}
        onSignIn={onSignIn}
      />

      {/* Hero positioned toward lower-middle of viewport */}
      <main className="relative z-10 flex flex-1 flex-col justify-end pb-10 pt-16 sm:pb-14">
        <LandingHero
          isSignedIn={isSignedIn}
          isCheckingAuth={isCheckingAuth}
          isSigningIn={isSigningIn}
          authError={authError}
          firebaseConfigured={firebaseConfigured}
          onSignIn={onSignIn}
          onEnterCommandCenter={() => onNavigateApp('command-center')}
          onSeeInAction={() => onNavigateApp('chat')}
        />
      </main>

      {/* Three Bottom Status Indicators */}
      <LandingStatusIndicators
        apiStatus={apiStatus}
        firebaseConfigured={firebaseConfigured}
      />
    </div>
  );
};
