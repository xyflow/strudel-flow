import { useEffect, useMemo, useRef } from 'react';
import type Hydra from 'hydra-synth';
import { analysers } from '@strudel/web';
import { useAppStore } from '@/store/app-store';
import { compileHydraGraph } from '@/lib/hydra/compiler';
import { getSchedulerNow } from '@/lib/strudel/compiler';
import { parseMiniNotation, type MiniNode } from '@/lib/strudel/mini-notation';

function parseMod(mod?: string): { op: string; value: number } | null {
  if (!mod) return null;
  const match = /^([*!/@])(\d+(?:\.\d+)?|\.\d+)/.exec(mod);
  if (!match) return null;
  const value = Number(match[2]);
  return Number.isFinite(value) ? { op: match[1], value } : null;
}

function stepWeight(node: MiniNode): number {
  const m = parseMod(node.mod);
  if (m?.op === '@') return Math.max(0.01, m.value);
  if (m?.op === '!') return Math.max(1, Math.round(m.value));
  return 1;
}

function evalMiniAt(node: MiniNode, cycle: number): number {
  const m = parseMod(node.mod);
  let t = cycle;
  if (m?.op === '*') t = cycle * m.value;
  else if (m?.op === '/') t = cycle / Math.max(0.01, m.value);

  if (node.type === 'rest') return 0;

  if (node.type === 'atom') {
    const n = Number(node.value);
    return Number.isFinite(n) ? n : 0;
  }

  if (node.type === 'alt') {
    if (node.items.length === 0) return 0;
    const idx =
      ((Math.floor(t) % node.items.length) + node.items.length) %
      node.items.length;
    const frac = ((t % 1) + 1) % 1;
    const subCycle = Math.floor(t / node.items.length) + frac;
    return evalMiniAt(node.items[idx], subCycle);
  }

  if (node.type === 'stack') {
    return node.items.length > 0 ? evalMiniAt(node.items[0], t) : 0;
  }

  // seq
  if (node.items.length === 0) return 0;
  const expanded: { item: MiniNode; weight: number }[] = [];
  for (const item of node.items) {
    const im = parseMod(item.mod);
    if (im?.op === '!') {
      const count = Math.max(1, Math.min(32, Math.round(im.value)));
      const stripped: MiniNode = { ...item, mod: undefined };
      for (let i = 0; i < count; i++) expanded.push({ item: stripped, weight: 1 });
    } else {
      expanded.push({ item, weight: stepWeight(item) });
    }
  }

  const totalWeight = expanded.reduce((acc, entry) => acc + entry.weight, 0);
  if (totalWeight <= 0) return 0;
  const phase = (((t % 1) + 1) % 1) * totalWeight;
  let cursor = 0;
  for (const entry of expanded) {
    const next = cursor + entry.weight;
    if (phase < next || entry === expanded[expanded.length - 1]) {
      const localPhase = (phase - cursor) / entry.weight;
      return evalMiniAt(entry.item, Math.floor(t) + localPhase);
    }
    cursor = next;
  }
  return 0;
}

function createHydraPatternHelper() {
  return (input: unknown) => {
    if (typeof input === 'number') return () => input;
    const raw = String(input ?? '').trim();
    const ast = parseMiniNotation(raw);
    if (!ast) {
      const fallback = Number(raw);
      return () => (Number.isFinite(fallback) ? fallback : 0);
    }
    return () => {
      const now = getSchedulerNow();
      const cycle = now > 0 ? now : performance.now() / 2000;
      return evalMiniAt(ast, cycle);
    };
  };
}

function runHydraCode(
  hydra: Hydra,
  rawCode: string,
  feedCanvas: HTMLCanvasElement | null,
) {
  const cleaned = rawCode
    .replace(/^\s*(?:await\s+)?initHydra\s*\([^)]*\)\s*;?/gm, '')
    .trim();
  if (!cleaned) {
    hydra.hush();
    return;
  }
  const synth = hydra.synth as Record<string, unknown>;
  if (feedCanvas && /\bs0\b/.test(cleaned)) {
    const s0 = synth.s0 as { init?: (opts: { src: HTMLCanvasElement }) => void } | undefined;
    s0?.init?.({ src: feedCanvas });
  }
  const scope: Record<string, unknown> = {
    ...synth,
    H: createHydraPatternHelper(),
    initHydra: async () => synth,
  };
  const keys = Object.keys(scope);
  const values = keys.map((key) => scope[key]);
  const fn = new Function(...keys, `"use strict";\n${cleaned}`);
  fn(...values);
}

export function HydraBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const feedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hydraRef = useRef<{ instance: Hydra; canvas: HTMLCanvasElement } | null>(
    null,
  );
  const nodes = useAppStore((state) => state.nodes);
  const edges = useAppStore((state) => state.edges);
  const isPlaying = useAppStore((state) => state.isPlaying);
  const updateNodeData = useAppStore((state) => state.updateNodeData);

  const compiled = useMemo(
    () => compileHydraGraph(nodes, edges),
    [nodes, edges],
  );

  const usesFeed = compiled.active && /\bs0\b/.test(compiled.code);
  const ownerKey = compiled.ownerNodeIds.join(',');

  // Drive live Strudel audio/visual feed canvas for src(s0)
  useEffect(() => {
    if (!usesFeed) return;
    if (!feedCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      feedCanvasRef.current = c;
    }
    const feed = feedCanvasRef.current;
    const ctx = feed.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const buf = new Float32Array(256);

    const draw = () => {
      const w = feed.width;
      const h = feed.height;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.fillRect(0, 0, w, h);

      const activeAnalyser = Object.values(analysers ?? {}).find(Boolean) as
        | AnalyserNode
        | undefined;

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();

      if (isPlaying && activeAnalyser && typeof activeAnalyser.getFloatTimeDomainData === 'function') {
        activeAnalyser.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) {
          const x = (i / (buf.length - 1)) * w;
          const y = h / 2 + buf[i] * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        const t = (getSchedulerNow() || performance.now() / 1200) * Math.PI * 2;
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
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [usesFeed, isPlaying]);

  useEffect(() => {
    if (!compiled.active) {
      hydraRef.current?.instance.hush();
      return;
    }

    let cancelled = false;
    const owners = ownerKey ? ownerKey.split(',') : [];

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
          );
          for (const id of owners) updateNodeData(id, { hydraError: null });
        } catch (error) {
          if (!cancelled) {
            const message =
              error instanceof Error ? error.message : String(error);
            for (const id of owners)
              updateNodeData(id, { hydraError: message });
          }
        }
      })();
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [compiled.active, compiled.code, ownerKey, usesFeed, updateNodeData]);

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
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-200"
      style={{
        opacity: compiled.active ? compiled.opacity : 0,
        visibility: compiled.active ? 'visible' : 'hidden',
      }}
    />
  );
}
