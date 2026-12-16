import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useAppStore } from '@/store/app-store';
import { CHRISTMAS_THEME_ID } from './christmas-theme';

const LazyFairyLights = lazy(() =>
  import('fairy-lights').then((mod) => ({ default: mod.FairyLights })),
);

const FESTIVE_COLORS = ['#ff3b30', '#ffd166', '#2ecc71', '#fff3c4'];

function FallbackFairyLights() {
  const bulbCount = 26;
  const bulbs = Array.from({ length: bulbCount }, (_, i) => {
    const t = i / (bulbCount - 1);
    const x = t * 100;
    // Three gentle festoon swags across the top
    const swagPhase = (t * 3) % 1;
    const y = 8 + Math.sin(swagPhase * Math.PI) * 26;
    const color = FESTIVE_COLORS[i % FESTIVE_COLORS.length];
    return { x, y, color, delay: (i * 0.23) % 2.4 };
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-30 h-14 overflow-hidden"
    >
      <svg
        viewBox="0 0 100 44"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <path
          d="M 0 8 Q 16.67 42 33.33 8 Q 50 42 66.67 8 Q 83.33 42 100 8"
          fill="none"
          stroke="#163b28"
          strokeWidth="0.4"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {bulbs.map((bulb, idx) => (
        <span
          key={idx}
          style={{
            left: `${bulb.x}%`,
            top: `${(bulb.y / 44) * 100}%`,
            backgroundColor: bulb.color,
            boxShadow: `0 0 10px 2px ${bulb.color}`,
            animation: `strudel-holiday-twinkle 2.4s ease-in-out ${bulb.delay}s infinite`,
          }}
          className="absolute -ml-1 -mt-1 size-2 rounded-full"
        />
      ))}
    </div>
  );
}

function GentleSnowfall() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const flakes = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.1 + Math.random() * 2.1,
      vy: 0.00025 + Math.random() * 0.00045,
      vx: (Math.random() - 0.5) * 0.00018,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.35,
    }));

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * ratio);
      canvas.height = Math.round(window.innerHeight * ratio);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      const w = canvas.width;
      const h = canvas.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);

      ctx.clearRect(0, 0, w, h);
      const isDark =
        document.documentElement.dataset.theme === 'dark' ||
        (!document.documentElement.dataset.theme &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);

      for (const f of flakes) {
        f.y += f.vy * (dt / 16);
        f.x += (f.vx + Math.sin(now * 0.0008 + f.phase) * 0.00012) * (dt / 16);
        if (f.y > 1.02) {
          f.y = -0.02;
          f.x = Math.random();
        }
        if (f.x < -0.02) f.x = 1.02;
        if (f.x > 1.02) f.x = -0.02;

        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r * ratio, 0, Math.PI * 2);
        ctx.fillStyle = isDark
          ? `rgba(255, 250, 238, ${f.alpha})`
          : `rgba(34, 92, 58, ${f.alpha * 0.38})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    const start = () => {
      lastTime = performance.now();
      rafId = requestAnimationFrame(draw);
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(rafId);
      else start();
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-full w-full"
    />
  );
}

/**
 * Seasonal holiday overlay (WebGPU Fairy Lights + gentle snowfall).
 * Only mounts when the "Holiday Mode" theme is active.
 * To remove in January: delete `src/components/seasonal/`, remove its import
 * from `src/data/css/themes.ts` and `src/App.tsx`, and `pnpm remove fairy-lights`.
 */
export function ChristmasOverlay() {
  const isChristmas = useAppStore((state) => state.theme === CHRISTMAS_THEME_ID);
  const [gpuUnavailable, setGpuUnavailable] = useState(false);

  if (!isChristmas) return null;

  return (
    <>
      <GentleSnowfall />
      {gpuUnavailable ? (
        <FallbackFairyLights />
      ) : (
        <Suspense fallback={null}>
          <LazyFairyLights
            position="fixed"
            zIndex={30}
            strands={3}
            drop={82}
            colors={FESTIVE_COLORS}
            wireColor="#163b28"
            glow={1.15}
            wallLight={0.85}
            animation="twinkle"
            interactive
            onUnavailable={() => setGpuUnavailable(true)}
          />
        </Suspense>
      )}
    </>
  );
}
