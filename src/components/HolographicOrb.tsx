import React, { useEffect, useRef } from 'react';
import type { UltronState } from '../types/ultron';

interface HolographicOrbProps {
  state: UltronState;
  audioLevel?: number; // 0..1 live amplitude when speaking
  compact?: boolean;
  resolvedTheme?: 'dark' | 'light';
  /** Keeps the public auth fallback on the original core while signed-in views use the particle hologram. */
  appearance?: 'classic' | 'violet-field';
  onCoreClick?: () => void;
}

interface Particle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  alpha: number;
  hueShift: number;
}

interface FieldParticle {
  theta: number;
  phi: number;
  wobble: number;
  seed: number;
}

const STATE_META: Record<
  UltronState,
  { label: string; sublabel: string; badgeClass: string; dotClass: string }
> = {
  idle: {
    label: 'STANDBY',
    sublabel: 'Core synchronized',
    badgeClass:
      'border-cyan-500/35 bg-cyan-500/10 text-cyan-800 dark:border-cyan-400/30 dark:text-cyan-200',
    dotClass: 'bg-cyan-500 dark:bg-cyan-400 shadow-[0_0_10px_#22d3ee]',
  },
  listening: {
    label: 'LISTENING',
    sublabel: 'Capturing voice input',
    badgeClass:
      'border-sky-500/45 bg-sky-500/15 text-sky-900 dark:border-sky-400/45 dark:text-sky-100',
    dotClass: 'bg-sky-500 dark:bg-sky-300 animate-ping',
  },
  thinking: {
    label: 'PROCESSING',
    sublabel: 'Analyzing intent & context',
    badgeClass:
      'border-violet-500/45 bg-violet-500/15 text-violet-900 dark:border-violet-400/45 dark:text-violet-200',
    dotClass: 'bg-violet-500 dark:bg-violet-400 animate-pulse',
  },
  speaking: {
    label: 'SPEAKING',
    sublabel: 'Vocal synthesis active',
    badgeClass:
      'border-cyan-500/50 bg-cyan-400/20 text-cyan-900 dark:border-cyan-300/50 dark:text-cyan-100',
    dotClass: 'bg-cyan-500 dark:bg-cyan-300 animate-pulse',
  },
  error: {
    label: 'SYSTEM ALERT',
    sublabel: 'Recoverable fault detected',
    badgeClass:
      'border-rose-500/45 bg-rose-500/15 text-rose-800 dark:border-rose-400/45 dark:text-rose-200',
    dotClass: 'bg-rose-500 dark:bg-rose-400 shadow-[0_0_10px_#fb7185]',
  },
};

export const HolographicOrb: React.FC<HolographicOrbProps> = ({
  state,
  audioLevel = 0,
  compact = false,
  resolvedTheme = 'dark',
  appearance = 'classic',
  onCoreClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<UltronState>(state);
  const audioRef = useRef<number>(audioLevel);
  const themeRef = useRef<'dark' | 'light'>(resolvedTheme);
  const appearanceRef = useRef<'classic' | 'violet-field'>(appearance);

  stateRef.current = state;
  audioRef.current = audioLevel;
  themeRef.current = resolvedTheme;
  appearanceRef.current = appearance;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = compact ? 150 : appearance === 'violet-field' ? 380 : 320;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const baseR = compact ? 42 : appearance === 'violet-field' ? 106 : 88;

    const particles: Particle[] = Array.from({ length: compact ? 26 : 54 }, (_, i) => ({
      angle: (Math.PI * 2 * i) / (compact ? 26 : 54),
      radius: baseR * (1.05 + (i % 5) * 0.14),
      speed: (0.004 + (i % 4) * 0.0025) * (i % 2 === 0 ? 1 : -1),
      size: compact ? 1.2 + (i % 2) * 0.8 : 1.4 + (i % 3) * 0.9,
      alpha: 0.35 + (i % 5) * 0.12,
      hueShift: i % 3,
    }));

    let rafId = 0;
    let time = 0;
    let smoothLevel = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // A deterministic, uneven sphere of particles. The perspective projection
    // below gives it a soft three-dimensional, living-cloud silhouette.
    const fieldParticles: FieldParticle[] = Array.from(
      { length: compact ? 460 : 2500 },
      (_, i) => {
        const ratio = i / Math.max(1, (compact ? 460 : 2500) - 1);
        return {
          theta: Math.acos(1 - 2 * ratio),
          phi: i * 2.399963229728653,
          wobble: 0.5 + ((i * 37) % 100) / 100,
          seed: ((i * 13) % 97) / 97,
        };
      },
    );

    const drawVioletField = (currentState: UltronState, level: number) => {
      const motion =
        currentState === 'thinking'
          ? 2.35
          : currentState === 'speaking'
            ? 1.6
            : currentState === 'listening'
              ? 1.25
              : 0.72;
      const pulse =
        currentState === 'idle'
          ? 0.94 + Math.sin(time * 0.028) * 0.035
          : 0.98 + level * 0.15 + Math.sin(time * 0.05) * 0.035;
      const fieldR = baseR * 1.12 * pulse;

      // Soft violet bloom, kept subtle so the point cloud stays sharp.
      const glow = ctx.createRadialGradient(cx, cy, fieldR * 0.05, cx, cy, fieldR * 1.58);
      glow.addColorStop(0, 'rgba(207, 108, 255, 0.13)');
      glow.addColorStop(0.55, 'rgba(144, 64, 226, 0.055)');
      glow.addColorStop(1, 'rgba(4, 3, 10, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, fieldR * 1.58, 0, Math.PI * 2);
      ctx.fill();

      // Floating orbital strands behind and over the particle field.
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = 'screen';
      for (let orbit = 0; orbit < 5; orbit++) {
        const phase = time * 0.006 * motion + orbit * 1.13;
        const radiusX = fieldR * (0.93 + (orbit % 2) * 0.14);
        const radiusY = fieldR * (0.4 + ((orbit + 1) % 3) * 0.09);
        ctx.save();
        ctx.rotate(phase * (orbit % 2 === 0 ? 1 : -1));
        ctx.strokeStyle = orbit % 2 === 0
          ? 'rgba(198, 104, 255, 0.18)'
          : 'rgba(133, 78, 227, 0.14)';
        ctx.lineWidth = compact ? 0.6 : 0.9;
        ctx.beginPath();
        ctx.ellipse(0, 0, radiusX, radiusY, Math.sin(phase * 0.7) * 0.58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Project the irregular point cloud from 3D to the canvas.
      for (const point of fieldParticles) {
        const wave =
          Math.sin(point.theta * 5.2 + point.phi * 1.9 + time * 0.014 * motion) * 0.095 +
          Math.cos(point.theta * 8.7 - point.phi * 2.3 - time * 0.009) * 0.06 +
          Math.sin(point.phi * 3.1 + time * 0.021) * 0.035;
        const radius = fieldR * (0.88 + wave + point.seed * 0.12 + level * 0.08);
        const sinTheta = Math.sin(point.theta);
        const localX = radius * sinTheta * Math.cos(point.phi);
        const localY = radius * Math.cos(point.theta);
        const localZ = radius * sinTheta * Math.sin(point.phi);
        const yaw = time * 0.0065 * motion;
        const pitch = 0.48 + Math.sin(time * 0.003) * 0.12;
        const xzX = localX * Math.cos(yaw) - localZ * Math.sin(yaw);
        const xzZ = localX * Math.sin(yaw) + localZ * Math.cos(yaw);
        const y = localY * Math.cos(pitch) - xzZ * Math.sin(pitch);
        const z = localY * Math.sin(pitch) + xzZ * Math.cos(pitch);
        const perspective = 2.5 / (2.5 - z / (fieldR * 1.45));
        const x = cx + xzX * perspective;
        const screenY = cy + y * perspective;
        const depth = Math.max(0, Math.min(1, (z / fieldR + 1) / 2));
        const alpha = 0.11 + depth * 0.48 + point.seed * 0.18;
        const size = (compact ? 0.5 : 0.55) + depth * (compact ? 0.85 : 1.15);
        const hue = 272 + Math.round(point.seed * 28) + (currentState === 'error' ? 40 : 0);

        ctx.fillStyle = `hsla(${hue}, 96%, ${68 + depth * 18}%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, screenY, size, 0, Math.PI * 2);
        ctx.fill();
      }

      // A few brighter nodes provide the holographic depth cue from the reference.
      const anchors = compact ? 3 : 6;
      for (let i = 0; i < anchors; i++) {
        const a = time * (0.012 + i * 0.0017) + i * 1.71;
        const r = fieldR * (0.52 + (i % 3) * 0.17);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a * 1.34) * r * 0.68;
        ctx.fillStyle = 'rgba(247, 170, 255, 0.9)';
        ctx.shadowColor = 'rgba(218, 87, 255, 0.85)';
        ctx.shadowBlur = compact ? 5 : 9;
        ctx.beginPath();
        ctx.arc(x, y, compact ? 1.2 : 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Listening gets two restrained echo rings instead of the blue HUD arcs.
      if (currentState === 'listening') {
        for (let ring = 0; ring < 2; ring++) {
          const p = (time * 0.014 + ring * 0.5) % 1;
          ctx.strokeStyle = `rgba(224, 155, 255, ${(1 - p) * 0.28})`;
          ctx.lineWidth = compact ? 0.7 : 1.1;
          ctx.beginPath();
          ctx.ellipse(cx, cy, fieldR * (0.95 + p * 0.48), fieldR * (0.72 + p * 0.36), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    };

    const draw = () => {
      const currentState = stateRef.current;
      const targetAudio =
        currentState === 'speaking'
          ? Math.max(audioRef.current, 0.25 + 0.35 * Math.abs(Math.sin(time * 0.14)))
          : currentState === 'listening'
            ? 0.28 + 0.14 * Math.sin(time * 0.1)
            : 0.06;

      smoothLevel += (targetAudio - smoothLevel) * 0.18;
      time += 1;

      ctx.clearRect(0, 0, size, size);

      if (appearanceRef.current === 'violet-field') {
        drawVioletField(currentState, smoothLevel);
        rafId = requestAnimationFrame(draw);
        return;
      }

      // Palette per state
      const palette =
        currentState === 'error'
          ? {
              primary: '251, 113, 133', // rose-400
              secondary: '244, 63, 94',
              accent: '253, 164, 175',
            }
          : currentState === 'thinking'
            ? {
                primary: '167, 139, 250', // violet-400
                secondary: '34, 211, 238', // cyan-400
                accent: '196, 181, 253',
              }
            : {
                primary: '34, 211, 238', // cyan-400
                secondary: '59, 130, 246', // blue-500
                accent: '165, 243, 252',
              };

      // Ambient holographic aura
      const auraPulse =
        currentState === 'idle'
          ? 1 + 0.04 * Math.sin(time * 0.04)
          : 1 + smoothLevel * 0.22;
      const auraGrad = ctx.createRadialGradient(
        cx,
        cy,
        baseR * 0.15,
        cx,
        cy,
        baseR * 1.75 * auraPulse,
      );
      auraGrad.addColorStop(0, `rgba(${palette.primary}, 0.28)`);
      auraGrad.addColorStop(0.45, `rgba(${palette.secondary}, 0.12)`);
      auraGrad.addColorStop(1, 'rgba(4, 7, 15, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.75 * auraPulse, 0, Math.PI * 2);
      ctx.fill();

      // Listening: expanding sound waves
      if (currentState === 'listening') {
        for (let w = 0; w < 3; w++) {
          const progress = ((time * 0.018 + w * 0.33) % 1);
          const waveR = baseR * (0.9 + progress * 0.85);
          const alpha = (1 - progress) * 0.55;
          ctx.strokeStyle = `rgba(${palette.primary}, ${alpha})`;
          ctx.lineWidth = compact ? 1.4 : 2;
          ctx.beginPath();
          ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Outer segmented HUD rings
      const speedMult =
        currentState === 'thinking' ? 2.6 : currentState === 'speaking' ? 1.5 : 0.7;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.008 * speedMult);
      ctx.strokeStyle = `rgba(${palette.primary}, 0.35)`;
      ctx.lineWidth = compact ? 1.1 : 1.6;
      ctx.setLineDash([baseR * 0.45, baseR * 0.18, baseR * 0.2, baseR * 0.22]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-time * 0.011 * speedMult);
      ctx.strokeStyle = `rgba(${palette.secondary}, 0.42)`;
      ctx.lineWidth = compact ? 1 : 1.4;
      ctx.setLineDash([baseR * 0.28, baseR * 0.32]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.07, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);

      // Orbiting particles
      for (const p of particles) {
        const pSpeed =
          currentState === 'thinking'
            ? p.speed * 3.4
            : currentState === 'speaking'
              ? p.speed * 1.9
              : p.speed;
        p.angle += pSpeed;
        const wobble =
          currentState === 'thinking'
            ? Math.sin(time * 0.07 + p.angle * 3) * (compact ? 4 : 9)
            : Math.sin(time * 0.03 + p.angle * 2) * (compact ? 2 : 4);
        const r = p.radius + wobble + smoothLevel * (compact ? 5 : 10);
        const px = cx + Math.cos(p.angle) * r;
        const py = cy + Math.sin(p.angle) * r;

        const color =
          p.hueShift === 0
            ? palette.primary
            : p.hueShift === 1
              ? palette.secondary
              : palette.accent;
        ctx.fillStyle = `rgba(${color}, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner Core Sphere
      const coreR =
        baseR *
        (0.76 +
          (currentState === 'idle'
            ? 0.025 * Math.sin(time * 0.05)
            : smoothLevel * 0.1));

      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.2,
        cy - coreR * 0.25,
        coreR * 0.08,
        cx,
        cy,
        coreR,
      );
      if (themeRef.current === 'light') {
        coreGrad.addColorStop(0, `rgba(${palette.accent}, 0.85)`);
        coreGrad.addColorStop(0.55, `rgba(${palette.primary}, 0.28)`);
        coreGrad.addColorStop(1, `rgba(15, 23, 42, 0.86)`);
      } else {
        coreGrad.addColorStop(0, `rgba(${palette.accent}, 0.32)`);
        coreGrad.addColorStop(0.55, `rgba(${palette.primary}, 0.16)`);
        coreGrad.addColorStop(1, `rgba(6, 12, 28, 0.9)`);
      }

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(${palette.primary}, 0.72)`;
      ctx.lineWidth = compact ? 1.4 : 2;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.stroke();

      // Futuristic Holographic Face Visor / Optics Geometry inside core
      const eyeOffsetX = coreR * 0.34;
      const eyeY = cy - coreR * 0.14;
      const eyeW = coreR * 0.24;
      const eyeH =
        currentState === 'thinking'
          ? coreR * 0.05
          : coreR * (0.09 + smoothLevel * 0.04);

      // Subtle brow arc
      ctx.strokeStyle = `rgba(${palette.accent}, 0.55)`;
      ctx.lineWidth = compact ? 1.2 : 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy + coreR * 0.1, coreR * 0.62, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();

      // Twin holographic optic bars
      ctx.fillStyle = `rgba(${palette.accent}, 0.92)`;
      ctx.shadowColor = `rgba(${palette.primary}, 0.9)`;
      ctx.shadowBlur = compact ? 8 : 14;

      // Left optic
      ctx.beginPath();
      ctx.roundRect(cx - eyeOffsetX - eyeW / 2, eyeY - eyeH / 2, eyeW, eyeH, 4);
      ctx.fill();

      // Right optic
      ctx.beginPath();
      ctx.roundRect(cx + eyeOffsetX - eyeW / 2, eyeY - eyeH / 2, eyeW, eyeH, 4);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Lower Vocal Matrix / Waveform inside face core
      const barCount = compact ? 9 : 15;
      const totalWidth = coreR * 0.92;
      const step = totalWidth / barCount;
      const waveY = cy + coreR * 0.28;

      for (let i = 0; i < barCount; i++) {
        const norm = i / (barCount - 1);
        const centerWeight = 1 - Math.abs(norm - 0.5) * 1.5;
        let barH = compact ? 2 : 3;

        if (currentState === 'speaking') {
          const wave = Math.abs(Math.sin(time * 0.22 + i * 0.65));
          barH = Math.max(3, (compact ? 14 : 28) * centerWeight * (0.25 + smoothLevel * 0.95) * wave);
        } else if (currentState === 'listening') {
          const wave = Math.abs(Math.sin(time * 0.14 + i * 0.5));
          barH = Math.max(3, (compact ? 10 : 18) * centerWeight * (0.35 + wave * 0.65));
        } else if (currentState === 'thinking') {
          const scan = Math.max(0.15, Math.sin(time * 0.18 - i * 0.55));
          barH = Math.max(2.5, (compact ? 8 : 14) * scan * centerWeight);
        } else if (currentState === 'error') {
          barH = i % 2 === 0 ? (compact ? 4 : 6) : (compact ? 2 : 3);
        } else {
          barH = Math.max(2, (compact ? 4 : 7) * centerWeight * (0.5 + 0.5 * Math.sin(time * 0.05 + i * 0.4)));
        }

        const bx = cx - totalWidth / 2 + i * step + step * 0.2;
        const bw = Math.max(2, step * 0.56);
        ctx.fillStyle = `rgba(${palette.primary}, ${currentState === 'idle' ? 0.55 : 0.9})`;
        ctx.beginPath();
        ctx.roundRect(bx, waveY - barH / 2, bw, barH, 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    if (reducedMotion) {
      draw();
    } else {
      rafId = requestAnimationFrame(draw);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [appearance, compact]);

  const meta = appearance === 'violet-field'
    ? {
        ...STATE_META[state],
        badgeClass:
          state === 'error'
            ? 'border-rose-400/45 bg-[#0e0a0d]/85 text-rose-200'
            : 'border-[#2a2a2a] bg-[#0a0a0e]/85 text-[#dddddd]',
        dotClass:
          state === 'error'
            ? 'bg-rose-400 shadow-[0_0_8px_#fb7185]'
            : state === 'thinking' || state === 'speaking' || state === 'listening'
              ? 'bg-[#d7c8ff] animate-pulse shadow-[0_0_10px_#aa88ff]'
              : 'bg-[#aa88ff] shadow-[0_0_8px_rgba(170,136,255,0.75)]',
      }
    : STATE_META[state];

  if (compact) {
    return (
      <div className="relative flex items-center justify-center">
        <canvas
          ref={canvasRef}
          onClick={onCoreClick}
          className={onCoreClick ? 'cursor-pointer' : undefined}
        />
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Subtle outer pulsing ring in listening mode */}
      {state === 'listening' && (
        <div className={`pointer-events-none absolute h-72 w-72 rounded-full animate-pulse-ring ${
          appearance === 'violet-field' ? 'border border-violet-400/35' : 'border border-cyan-400/35'
        }`} />
      )}

      <div
        onClick={onCoreClick}
        role={onCoreClick ? 'button' : undefined}
        tabIndex={onCoreClick ? 0 : undefined}
        onKeyDown={(e) => {
          if (onCoreClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onCoreClick();
          }
        }}
        title={onCoreClick ? 'Click ULTRON core to Push-to-Talk' : undefined}
        className={`relative flex items-center justify-center rounded-full transition-transform duration-300 ${
          onCoreClick ? 'cursor-pointer hover:scale-[1.02] active:scale-[0.99]' : ''
        }`}
      >
        <canvas ref={canvasRef} className="block" />
      </div>

      {/* State telemetry tag */}
      <div
        className={`mt-2 inline-flex items-center gap-2 rounded-[4px] border px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.16em] backdrop-blur-md transition-colors ${meta.badgeClass}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
        <span className="text-[#d7c8ff]">{meta.label}</span>
        <span className="text-[#8a8a8a]">/</span>
        <span className="text-[#8a8a8a]">{meta.sublabel}</span>
      </div>
    </div>
  );
};
