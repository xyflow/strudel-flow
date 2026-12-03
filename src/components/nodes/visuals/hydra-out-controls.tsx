import { Eye, EyeOff } from 'lucide-react';
import type { CustomControlsProps } from '../define-node';
import { cn } from '@/lib/utils';

export type HydraOutData = {
  buffer?: string;
  opacity?: number;
  hydraError?: string | null;
  state?: 'running' | 'paused' | 'stopped';
};

const BUFFERS = ['o0', 'o1', 'o2', 'o3'] as const;

export function HydraOutControls({
  values,
  onChange,
}: CustomControlsProps<HydraOutData>) {
  const buffer = values.buffer ?? 'o0';
  const opacity =
    typeof values.opacity === 'number' && Number.isFinite(values.opacity)
      ? values.opacity
      : 0.45;
  const paused = values.state === 'paused';

  return (
    <div className="nodrag flex w-56 flex-col gap-2.5 px-3 pt-0.5 pb-3 font-mono text-xs">
      <div className="grid grid-cols-4 gap-1">
        {BUFFERS.map((buf) => {
          const active = buffer === buf;
          return (
            <button
              key={buf}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ buffer: buf })}
              className={cn(
                'h-7 rounded border text-[11px] transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground',
              )}
            >
              {buf}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={paused ? 'Show Hydra background' : 'Hide Hydra background'}
          aria-pressed={!paused}
          onClick={() => onChange({ state: paused ? 'running' : 'paused' })}
          className={cn(
            'inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] transition-colors',
            paused
              ? 'border-border/70 bg-muted/40 text-muted-foreground'
              : 'border-primary/40 bg-primary/12 text-primary',
          )}
        >
          {paused ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
          {paused ? 'Off' : 'Live'}
        </button>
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
          className="nodrag nopan h-1.5 flex-1 accent-primary"
        />
        <span className="w-8 text-right text-[10px] tabular-nums text-muted-foreground">
          {Math.round(opacity * 100)}%
        </span>
      </div>

      {values.hydraError && (
        <div className="truncate rounded border border-destructive/40 bg-destructive/10 px-2 py-1 text-[10px] text-destructive">
          {values.hydraError}
        </div>
      )}
    </div>
  );
}
