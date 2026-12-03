import { useEffect, useMemo, useRef } from 'react';
import type Hydra from 'hydra-synth';
import { useAppStore } from '@/store/app-store';
import { compileHydraGraph } from '@/lib/hydra-compiler';

function runHydraCode(hydra: Hydra, rawCode: string) {
  const cleaned = rawCode
    .replace(/^\s*(?:await\s+)?initHydra\s*\([^)]*\)\s*;?/gm, '')
    .trim();
  if (!cleaned) {
    hydra.hush();
    return;
  }
  const synth = hydra.synth;
  const scope: Record<string, unknown> = {
    ...synth,
    initHydra: async () => synth,
  };
  const keys = Object.keys(scope);
  const values = keys.map((key) => scope[key]);
  const fn = new Function(...keys, `"use strict";\n${cleaned}`);
  fn(...values);
}

export function HydraBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hydraRef = useRef<{ instance: Hydra; canvas: HTMLCanvasElement } | null>(
    null,
  );
  const nodes = useAppStore((state) => state.nodes);
  const edges = useAppStore((state) => state.edges);
  const updateNodeData = useAppStore((state) => state.updateNodeData);

  const compiled = useMemo(
    () => compileHydraGraph(nodes, edges),
    [nodes, edges],
  );

  const ownerKey = compiled.ownerNodeIds.join(',');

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
          runHydraCode(hydraRef.current.instance, compiled.code);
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
  }, [compiled.active, compiled.code, ownerKey, updateNodeData]);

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
