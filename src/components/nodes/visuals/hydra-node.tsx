import type { CustomControlsProps } from '../types';
import { highlightStrudelCode } from '@/lib/strudel/highlight';

export type HydraData = {
  code?: string;
  opacity?: number;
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

  return (
    <div className="nodrag flex w-80 flex-col gap-2 px-2.5 pt-0.5 pb-2.5">
      <div className="nowheel relative max-h-60 overflow-x-hidden overflow-y-auto rounded-md border border-border/60 bg-background/85">
        <pre
          aria-hidden="true"
          className="pointer-events-none min-h-24 px-3.5 py-2.5 font-mono text-xs leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground/90"
        >
          {code ? (
            highlightStrudelCode(code)
          ) : (
            <span className="italic text-muted-foreground/50">
              {'// hydra code'}
            </span>
          )}
          {'\n'}
        </pre>
        <textarea
          aria-label="Hydra code"
          spellCheck={false}
          value={code}
          onChange={(event) => onChange({ code: event.target.value })}
          className="nodrag nopan absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent px-3.5 py-2.5 font-mono text-xs leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] text-transparent caret-foreground outline-none selection:bg-primary/25"
        />
      </div>
      <div className="flex items-center gap-2 px-0.5 font-mono">
        <span className="text-[10px] text-muted-foreground">Opacity</span>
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
    </div>
  );
}
