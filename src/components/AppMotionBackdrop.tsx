import React, { useEffect, useRef } from 'react';

interface AppMotionBackdropProps {
  resolvedTheme: 'dark' | 'light';
}

interface FieldParticle {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  radius: number;
  baseAlpha: number;
  driftPhase: number;
  driftSpeed: number;
  isLavender: boolean;
}

/**
 * Authenticated-only Canvas 2D motion-research particle field.
 * Renders dense monochrome particles with sparse lavender (#aa88ff / #d7c8ff) nodes,
 * slow parallax drift, subtle cursor stirring with smooth settle, and static reduced-motion fallback.
 */
export const AppMotionBackdrop: React.FC<AppMotionBackdropProps> = ({
  resolvedTheme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<'dark' | 'light'>(resolvedTheme);
  themeRef.current = resolvedTheme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles: FieldParticle[] = [];

    const buildParticles = (w: number, h: number) => {
      const isMobile = w < 768;
      const count = reducedMotion ? (isMobile ? 90 : 180) : isMobile ? 140 : 340;
      particles = Array.from({ length: count }, (_, i) => {
        const hx = Math.random() * w;
        const hy = Math.random() * h;
        const z = 0.28 + Math.random() * 0.72;
        return {
          homeX: hx,
          homeY: hy,
          x: hx,
          y: hy,
          vx: 0,
          vy: 0,
          z,
          radius: (0.55 + z * 1.15) * (isMobile ? 0.9 : 1),
          baseAlpha: 0.14 + z * 0.42,
          driftPhase: Math.random() * Math.PI * 2,
          driftSpeed: 0.18 + Math.random() * 0.35,
          isLavender: i % 9 === 0,
        };
      });
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildParticles(width, height);
    };

    resize();

    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || e.pointerType !== 'mouse') return;
      const dx = pointer.active ? e.clientX - pointer.x : 0;
      const dy = pointer.active ? e.clientY - pointer.y : 0;
      pointer.vx = Math.max(-18, Math.min(18, dx * 0.35));
      pointer.vy = Math.max(-18, Math.min(18, dy * 0.35));
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const drawFrame = (tSec: number) => {
      const isLight = themeRef.current === 'light';
      ctx.fillStyle = isLight ? '#f3f3f6' : '#050507';
      ctx.fillRect(0, 0, width, height);

      // Restrained laboratory radial field gradient behind particles
      const g = ctx.createRadialGradient(
        width * 0.32,
        height * 0.56,
        0,
        width * 0.32,
        height * 0.56,
        Math.max(width, height) * 0.65,
      );
      if (isLight) {
        g.addColorStop(0, 'rgba(170, 136, 255, 0.08)');
        g.addColorStop(0.55, 'rgba(215, 200, 255, 0.04)');
        g.addColorStop(1, 'rgba(243, 243, 246, 0)');
      } else {
        g.addColorStop(0, 'rgba(170, 136, 255, 0.075)');
        g.addColorStop(0.5, 'rgba(215, 200, 255, 0.025)');
        g.addColorStop(1, 'rgba(5, 5, 7, 0)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);

      const influenceRadius = 150;
      const influenceSq = influenceRadius * influenceRadius;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reducedMotion) {
          const driftX = Math.sin(tSec * p.driftSpeed + p.driftPhase) * (10 * p.z);
          const driftY = Math.cos(tSec * p.driftSpeed * 0.8 + p.driftPhase) * (8 * p.z);
          const targetX = p.homeX + driftX;
          const targetY = p.homeY + driftY;

          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < influenceSq && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / influenceRadius) * 0.75 * p.z;
              p.vx += (dx / dist) * force + pointer.vx * force * 0.08;
              p.vy += (dy / dist) * force + pointer.vy * force * 0.08;
            }
          }

          // Smooth spring return and velocity damping so particles settle cleanly
          p.vx += (targetX - p.x) * 0.018;
          p.vy += (targetY - p.y) * 0.018;
          p.vx *= 0.9;
          p.vy *= 0.9;
          p.x += p.vx;
          p.y += p.vy;
        }

        if (p.isLavender) {
          ctx.fillStyle = isLight
            ? `rgba(116, 78, 224, ${Math.min(0.7, p.baseAlpha + 0.14)})`
            : `rgba(170, 136, 255, ${Math.min(0.85, p.baseAlpha + 0.16)})`;
        } else {
          ctx.fillStyle = isLight
            ? `rgba(24, 24, 32, ${p.baseAlpha * 0.62})`
            : `rgba(221, 221, 221, ${p.baseAlpha})`;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      pointer.vx *= 0.85;
      pointer.vy *= 0.85;
    };

    let rafId = 0;
    const t0 = performance.now();
    let isDocVisible = !document.hidden;

    const handleVisibility = () => {
      isDocVisible = !document.hidden;
    };

    const handleResize = () => {
      resize();
      if (reducedMotion) {
        drawFrame(0);
      }
    };

    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibility);
    if (!reducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerleave', onPointerLeave);
    }

    if (reducedMotion) {
      drawFrame(0);
    } else {
      const tick = (now: number) => {
        if (isDocVisible) {
          drawFrame((now - t0) / 1000);
        }
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="ultron-motion-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {/* Subtle 1px research grid & vignette */}
      <div className="ultron-motion-grid" />
    </div>
  );
};
