import { useEffect, useRef } from 'react';
import { analysers, drawTimeScope } from '@strudel/web';
import type { CustomControlsProps } from '../../types';
import { ParameterKnob } from '../../shared/parameter-knob';
import { useAppStore } from '@/store/app-store';
import { findConnectedComponents } from '@/lib/graph-utils';
import {
  DEFAULT_SCOPE_SCALE,
  scopeIdForGroup,
  type ScopeData,
} from './scope';

export function ScopeNode({
  values: data,
  onChange,
  isPlaying: playing,
  isMuted,
  id,
}: CustomControlsProps<ScopeData>) {
  const scopeId = useAppStore((state) =>
    scopeIdForGroup(
      findConnectedComponents(state.nodes, state.edges).find((ids) =>
        ids.includes(id),
      )?.[0] ?? id,
    ),
  );
  const canvas = useRef<HTMLCanvasElement>(null);
  const scale = Number(data.scopeScale ?? DEFAULT_SCOPE_SCALE);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    let frame: number;
    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(element.clientWidth * ratio);
      const height = Math.round(element.clientHeight * ratio);
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      const active = playing && !isMuted;
      drawTimeScope(active ? analysers[scopeId] : undefined, {
        id: scopeId,
        ctx,
        scale: Number.isFinite(scale) ? scale : DEFAULT_SCOPE_SCALE,
        pos: 0.5,
        color: getComputedStyle(ctx.canvas).color,
      });
      if (active) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [scopeId, scale, playing, isMuted]);

  return (
    <div className="w-72 max-w-[calc(100vw-32px)] space-y-3 px-4 pb-4">
      <canvas
        ref={canvas}
        role="img"
        aria-label="Audio waveform"
        className="h-28 w-full rounded border border-border bg-background text-primary"
      />
      <div className="flex justify-center">
        <ParameterKnob
          label="Scale"
          value={scale}
          min={0.1}
          max={4}
          step={0.05}
          format={(value) => String(Number(value.toFixed(2)))}
          onChange={(value) => onChange({ scopeScale: String(value) })}
        />
      </div>
    </div>
  );
}
