import { useEffect, useRef } from 'react';
import type Hydra from 'hydra-synth';
import { useAppStore } from '@/store/app-store';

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
  const hydraNode = useAppStore((state) =>
    state.nodes.find(
      (node) => node.type === 'hydra-node' && node.data.state !== 'paused',
    ),
  );
  const updateNodeData = useAppStore((state) => state.updateNodeData);

  const activeId = hydraNode?.id;
  const code =
    typeof hydraNode?.data.code === 'string' ? hydraNode.data.code : '';
  const opacity =
    typeof hydraNode?.data.opacity === 'number' &&
    Number.isFinite(hydraNode.data.opacity)
      ? hydraNode.data.opacity
      : 0.45;

  useEffect(() => {
    if (!activeId) {
      hydraRef.current?.instance.hush();
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const canvas = canvasRef.current;
          if (!canvas || cancelled) return;

          if (typeof (globalThis as Record<string, unknown>).global === 'undefined') {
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
          runHydraCode(hydraRef.current.instance, code);
          updateNodeData(activeId, { hydraError: null });
        } catch (error) {
          if (!cancelled) {
            updateNodeData(activeId, {
              hydraError:
                error instanceof Error ? error.message : String(error),
            });
          }
        }
      })();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeId, code, updateNodeData]);

  useEffect(() => {
    if (!activeId) return;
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
  }, [activeId]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-200"
      style={{
        opacity: activeId ? opacity : 0,
        visibility: activeId ? 'visible' : 'hidden',
      }}
    />
  );
}
