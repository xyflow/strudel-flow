import { Eye, EyeOff } from 'lucide-react';
import type { CustomControlsProps } from '../define-node';
import { cn } from '@/lib/utils';

export type HydraData = {
  code?: string;
  opacity?: number;
  hydraError?: string | null;
  state?: 'running' | 'paused' | 'stopped';
};

export const DEFAULT_HYDRA_CODE = `osc(10, 0.1, 0.8)
  .kaleid(4)
  .out()`;

export function HydraNodeControls({
  values,
  onChange,
}: CustomControlsProps<HydraData>) {
  const code = values.code ?? DEFAULT_HYDRA_CODE;
  const opacity =
    typeof values.opacity === 'number' && Number.isFinite(values.opacity)
      ? values.opacity
      : 0.45;
  const paused = values.state === 'paused';

  return (
    <div className="nodrag flex w-76 flex-col gap-2 px-3 pt-0.5 pb-3 font-mono text-xs">
      <textarea
        aria-label="Hydra code"
        rows={6}
        spellCheck={false}
        value={code}
        onChange={(event) => onChange({ code: event.target.value })}
        className="nodrag nopan w-full resize-y rounded-md border border-border/70 bg-muted/35 p-2 text-[11px] leading-relaxed text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
      />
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
