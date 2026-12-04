import { useState } from 'react';
import { ChevronDown, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import type { PadMode } from './pad';

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-medium text-muted-foreground">
        {label}
      </div>
      <div className="flex h-10 items-center justify-between rounded-md border border-border bg-background/60 p-1">
        <button
          type="button"
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="nodrag grid size-8 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35"
        >
          <Minus className="size-3.5" />
        </button>
        <span className="min-w-8 text-center font-mono text-xs font-medium tabular-nums">
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="nodrag grid size-8 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

const fieldLabel = 'text-[11px] font-medium text-muted-foreground';

const MODE_LABELS: Record<PadMode, string> = {
  arp: 'Arp',
  chord: 'Chord',
  alt: 'Alt',
};

export function PadSettingsAccordion({
  steps,
  onStepsChange,
  mode,
  onModeChange,
}: {
  steps: number;
  onStepsChange: (steps: number) => void;
  mode: PadMode;
  onModeChange: (mode: PadMode) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="w-full font-sans tracking-normal">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="nodrag flex w-full items-center justify-between gap-2 rounded-md py-2 text-xs font-normal tracking-normal text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex min-w-0 items-center gap-2">
          <SlidersHorizontal className="size-3.5 shrink-0" />
          <span className="shrink-0 text-[11px]">
            {steps} steps · {MODE_LABELS[mode]}
          </span>
        </span>
        <ChevronDown
          className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="nodrag flex w-0 min-w-full flex-col gap-3 border-t border-border/70 pt-3 pb-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-28 flex-1">
              <Stepper
                label="Steps"
                value={steps}
                min={1}
                max={16}
                onChange={onStepsChange}
              />
            </div>
            <div className="min-w-36 flex-[2] space-y-1.5">
              <div className={fieldLabel}>Mode</div>
              <div
                role="group"
                aria-label="Pad mode"
                className="flex h-10 gap-1 rounded-md border border-border bg-background/60 p-1"
              >
                {(['arp', 'chord', 'alt'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={mode === option}
                    onClick={() => onModeChange(option)}
                    className="nodrag flex-1 rounded-sm px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-foreground"
                  >
                    {MODE_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
