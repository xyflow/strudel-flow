import type { CustomControlsProps } from '../types';

export type HydraOutData = {
  buffer?: string;
  opacity?: number;
  hydraError?: string | null;
  state?: 'running' | 'paused' | 'stopped';
};

export function HydraOutControls({
  values,
  onChange,
}: CustomControlsProps<HydraOutData>) {
  const opacity =
    typeof values.opacity === 'number' && Number.isFinite(values.opacity)
      ? values.opacity
      : 0.45;

  return (
    <div className="nodrag flex w-56 flex-col gap-2 px-3 pt-0.5 pb-3 font-mono text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">Opacity</span>
        <span className="text-[11px] tabular-nums text-foreground">
          {Math.round(opacity * 100)}%
        </span>
      </div>

      <input
        type="range"
        aria-label="Background opacity"
        min={0}
        max={1}
        step={0.05}
        value={opacity}
        onChange={(event) =>
          onChange({ opacity: Number(event.target.value) })
        }
        className="nodrag nopan h-1.5 w-full cursor-pointer accent-primary"
      />

      {values.hydraError && (
        <div className="truncate rounded border border-destructive/40 bg-destructive/10 px-2 py-1 text-[10px] text-destructive">
          {values.hydraError}
        </div>
      )}
    </div>
  );
}
