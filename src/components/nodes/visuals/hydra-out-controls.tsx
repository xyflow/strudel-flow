import { Eye, EyeOff } from 'lucide-react';
import type { CustomControlsProps } from '../types';
import { cn } from '@/lib/utils';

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
  const paused = values.state === 'paused';

  return (
    <div className="nodrag flex w-56 flex-col gap-2.5 px-3 pt-0.5 pb-3 font-mono text-xs">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={paused ? 'Show visuals' : 'Hide visuals'}
          aria-pressed={!paused}
          onClick={() => onChange({ state: paused ? 'running' : 'paused' })}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition-colors',
            paused
              ? 'border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground'
              : 'border-primary/40 bg-primary/12 text-primary',
          )}
        >
          {paused ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          <span>{paused ? 'Hidden' : 'Visible'}</span>
        </button>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {Math.round(opacity * 100)}%
        </span>
      </div>

      <input
        type="range"
        aria-label="Background opacity"
        min={0.1}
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
