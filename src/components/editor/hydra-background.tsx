import { useEffect, useMemo, useRef, useState } from 'react';
import type Hydra from 'hydra-synth';
import { analysers, mini } from '@strudel/web';
import { useAppStore } from '@/store/app-store';
import { compileHydraGraph } from '@/lib/hydra/compiler';
import { getSchedulerNow } from '@/lib/strudel/compiler';

type HydraAudioController = {
  fft: number[];
  bins: number;
  smooth: number;
  cutoff: number;
  scale: number;
  visible: boolean;
  setBins: (n: number) => void;
  setSmooth: (s: number) => void;
  setCutoff: (c: number) => void;
  setScale: (s: number) => void;
  show: () => void;
  hide: () => void;
};

function createHydraAudioController(
  onVisibilityChange: (visible: boolean) => void,
): HydraAudioController {
  const ctrl: HydraAudioController = {
    fft: [0, 0, 0, 0],
    bins: 4,
    smooth: 0.4,
    cutoff: 0,
    scale: 1,
    visible: false,
    setBins(n: number) {
      const count = Math.max(1, Math.min(16, Math.round(Number(n) || 4)));
      ctrl.bins = count;
      ctrl.fft = Array.from({ length: count }, (_, i) => ctrl.fft[i] ?? 0);
    },
    setSmooth(s: number) {
      const val = Number(s);
      if (Number.isFinite(val)) ctrl.smooth = Math.max(0, Math.min(0.99, val));
    },
    setCutoff(c: number) {
      const val = Number(c);
      if (Number.isFinite(val)) ctrl.cutoff = Math.max(0, val);
    },
    setScale(s: number) {
      const val = Number(s);
      if (Number.isFinite(val) && val > 0) ctrl.scale = val;
    },
    show() {
      ctrl.visible = true;
      onVisibilityChange(true);
    },
    hide() {
      ctrl.visible = false;
      onVisibilityChange(false);
    },
  };
  return ctrl;
}

function createHydraPatternHelper() {
  return (input: unknown) => {
    if (typeof input === 'number') return () => input;
    const raw = String(input ?? '').trim();
    if (!raw) return () => 0;
    try {
      const pattern = mini(raw);
      return () => {
        const now = getSchedulerNow();
        const cycle = now > 0 ? now : performance.now() / 2000;
        const hap = pattern.queryArc(cycle, cycle + 0.001)[0];
        const value = Number(hap?.value);
        return Number.isFinite(value) ? value : 0;
      };
    } catch {
      const fallback = Number(raw);
      return () => (Number.isFinite(fallback) ? fallback : 0);
    }
  };
}

function runHydraCode(
  hydra: Hydra,
  rawCode: string,
  feedCanvas: HTMLCanvasElement | null,
  audioCtrl: HydraAudioController,
) {
  const cleaned = rawCode
    .replace(/^\s*(?:await\s+)?initHydra\s*\([^)]*\)\s*;?/gm, '')
    .trim();
  if (!cleaned) {
    hydra.hush();
    return;
  }
  const synth = hydra.synth as Record<string, unknown>;
  if (
    feedCanvas &&
    /\bs0\b/.test(cleaned) &&
    !/\bs0\s*\.\s*init/.test(cleaned)
  ) {
    const s0 = synth.s0 as
      | { init?: (opts: { src: HTMLCanvasElement }) => void }
      | undefined;
    s0?.init?.({ src: feedCanvas });
  }

  // Expose a live Proxy over hydra.synth so `time`, `mouse`, `width`, `height`,
  // `speed = ...`, `bpm = ...`, `update = ...`, `setFunction`, `render`, and `a.fft`
  // all read and write live synth state.
  const extras: Record<string, unknown> = {
    a: audioCtrl,
    H: createHydraPatternHelper(),
    initHydra: async () => synth,
  };
  const liveScope = new Proxy(synth, {
    has: (target, prop) =>
      typeof prop === 'symbol'
        ? prop in target
        : prop in extras || prop in target,
    get: (target, prop) => {
      if (typeof prop === 'string' && prop in extras) return extras[prop];
      return Reflect.get(target, prop);
    },
    set: (target, prop, value) => {
      if (typeof prop === 'string' && prop in extras) {
        extras[prop] = value;
        return true;
      }
      return Reflect.set(target, prop, value);
    },
  });

  const fn = new Function('__scope__', `with (__scope__) {\n${cleaned}\n}`);
  fn(liveScope);
}

export function HydraBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const feedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hydraRef = useRef<{ instance: Hydra; canvas: HTMLCanvasElement } | null>(
    null,
  );
  const [showFft, setShowFft] = useState(false);
  const audioRef = useRef<HydraAudioController | null>(null);
  if (!audioRef.current) {
    audioRef.current = createHydraAudioController(setShowFft);
  }

  const nodes = useAppStore((state) => state.nodes);
  const edges = useAppStore((state) => state.edges);
  const isPlaying = useAppStore((state) => state.isPlaying);
  const cpm = useAppStore((state) => state.cpm);

  const compiled = useMemo(
    () => compileHydraGraph(nodes, edges),
    [nodes, edges],
  );

  const usesFeed = compiled.active && /\bs0\b/.test(compiled.code);

  // Keep Hydra's internal bpm synced with Strudel's tempo
  useEffect(() => {
    const bpm = Number(cpm);
    if (hydraRef.current && Number.isFinite(bpm) && bpm > 0) {
      (hydraRef.current.instance.synth as Record<string, unknown>).bpm = bpm;
    }
  }, [cpm, compiled.active]);

  // Drive Strudel-reactive audio FFT (`a.fft`) + `src(s0)` feed canvas
  useEffect(() => {
    if (!compiled.active) return;

    if (usesFeed && !feedCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      feedCanvasRef.current = c;
    }

    let rafId = 0;
    const waveBuf = new Float32Array(256);
    const freqBuf = new Uint8Array(256);

    const tick = () => {
      const activeAnalyser = Object.values(analysers ?? {}).find(Boolean) as
        | AnalyserNode
        | undefined;

      // Update live a.fft bins from Strudel's audio analyser
      const audio = audioRef.current!;
      if (
        isPlaying &&
        activeAnalyser &&
        typeof activeAnalyser.getByteFrequencyData === 'function'
      ) {
        activeAnalyser.getByteFrequencyData(freqBuf);
        const binWidth = Math.max(1, Math.floor(freqBuf.length / audio.bins));
        for (let b = 0; b < audio.bins; b++) {
          let sum = 0;
          const start = b * binWidth;
          for (let i = start; i < start + binWidth && i < freqBuf.length; i++) {
            sum += freqBuf[i];
          }
          const avg = sum / binWidth / 255;
          const scaled = Math.max(0, (avg - audio.cutoff) * audio.scale);
          const prev = audio.fft[b] ?? 0;
          audio.fft[b] = prev * audio.smooth + scaled * (1 - audio.smooth);
        }
      } else {
        for (let b = 0; b < audio.bins; b++) {
          audio.fft[b] = (audio.fft[b] ?? 0) * 0.85;
        }
      }

      // Optional FFT monitor overlay when user calls `a.show()`
      if (audio.visible && fftCanvasRef.current) {
        const fc = fftCanvasRef.current;
        const fctx = fc.getContext('2d');
        if (fctx) {
          fctx.clearRect(0, 0, fc.width, fc.height);
          const w = fc.width / audio.bins;
          fctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          for (let b = 0; b < audio.bins; b++) {
            const barH = Math.min(1, audio.fft[b] ?? 0) * (fc.height - 6);
            fctx.fillRect(b * w + 2, fc.height - barH - 2, Math.max(2, w - 4), barH);
          }
        }
      }

      // Draw s0 live waveform feed when src(s0) is used
      if (usesFeed && feedCanvasRef.current) {
        const feed = feedCanvasRef.current;
        const ctx = feed.getContext('2d');
        if (ctx) {
          const w = feed.width;
          const h = feed.height;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.beginPath();

          if (
            isPlaying &&
            activeAnalyser &&
            typeof activeAnalyser.getFloatTimeDomainData === 'function'
          ) {
            activeAnalyser.getFloatTimeDomainData(waveBuf);
            for (let i = 0; i < waveBuf.length; i++) {
              const x = (i / (waveBuf.length - 1)) * w;
              const y = h / 2 + waveBuf[i] * (h * 0.42);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          } else {
            const t =
              (getSchedulerNow() || performance.now() / 1200) * Math.PI * 2;
            for (let i = 0; i <= 64; i++) {
              const x = (i / 64) * w;
              const norm = i / 64;
              const y =
                h / 2 +
                Math.sin(norm * Math.PI * 4 + t) * (h * 0.22) +
                Math.cos(norm * Math.PI * 9 - t * 1.5) * (h * 0.08);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          }
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [compiled.active, usesFeed, isPlaying]);

  useEffect(() => {
    if (!compiled.active) {
      hydraRef.current?.instance.hush();
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const canvas = canvasRef.current;
          if (!canvas || cancelled) return;

          if (
            typeof (globalThis as Record<string, unknown>).global ===
            'undefined'
          ) {
            (globalThis as Record<string, unknown>).global = globalThis;
          }

          if (!hydraRef.current || hydraRef.current.canvas !== canvas) {
            const { default: HydraCtor } = await import('hydra-synth');
            if (cancelled || canvasRef.current !== canvas) return;
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            const instance = new HydraCtor({
              canvas,
              width: window.innerWidth,
              height: window.innerHeight,
              makeGlobal: false,
              autoLoop: true,
              detectAudio: false,
              enableStreamCapture: false,
            });
            const bpm = Number(useAppStore.getState().cpm);
            if (Number.isFinite(bpm) && bpm > 0) {
              (instance.synth as Record<string, unknown>).bpm = bpm;
            }
            hydraRef.current = { instance, canvas };
          }
          if (cancelled || !hydraRef.current) return;
          if (usesFeed && !feedCanvasRef.current) {
            const c = document.createElement('canvas');
            c.width = 320;
            c.height = 180;
            feedCanvasRef.current = c;
          }
          runHydraCode(
            hydraRef.current.instance,
            compiled.code,
            usesFeed ? feedCanvasRef.current : null,
            audioRef.current!,
          );
        } catch (error) {
          console.warn('Hydra evaluation skipped:', error);
        }
      })();
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [compiled.active, compiled.code, usesFeed]);

  useEffect(() => {
    if (!compiled.active) return;
    const onResize = () => {
      const canvas = canvasRef.current;
      if (!canvas || !hydraRef.current) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      hydraRef.current.instance.setResolution(
        window.innerWidth,
        window.innerHeight,
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [compiled.active]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-200"
        style={{
          opacity: compiled.active ? compiled.opacity : 0,
          visibility: compiled.active ? 'visible' : 'hidden',
        }}
      />
      {compiled.active && showFft && (
        <canvas
          ref={fftCanvasRef}
          width={140}
          height={48}
          aria-hidden="true"
          className="pointer-events-none fixed right-6 bottom-6 z-20 rounded-md border border-border/60 bg-background/70 p-1"
        />
      )}
    </>
  );
}
