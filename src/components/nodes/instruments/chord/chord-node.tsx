import type { CustomControlsProps } from '../../define-node';
import type { ChordData, PitchedChordBar } from './chord';
import {
  chordProgression,
  chordLabels,
  DEFAULTS,
  detectChordName,
  transposeBar,
} from './chord';
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { KEY_OPTIONS } from '@/data/sounds';
import { cn } from '@/lib/utils';

function PitchedChordControls({
  bars,
  onChange,
}: {
  bars: PitchedChordBar[];
  onChange: (bars: PitchedChordBar[]) => void;
}) {
  const [selectedBar, setSelectedBar] = useState(0);
  const activeBar = Math.min(selectedBar, Math.max(0, bars.length - 1));
  const currentBar = bars[activeBar] ?? [];

  const updateBar = (index: number, next: PitchedChordBar) =>
    onChange(bars.map((bar, i) => (i === index ? next : bar)));

  const removeBar = (index: number) => {
    if (bars.length <= 1) return;
    const next = bars.filter((_, i) => i !== index);
    onChange(next);
    setSelectedBar(Math.min(activeBar, next.length - 1));
  };

  const addBar = () => {
    if (bars.length >= 16) return;
    const clone = currentBar.map((c) => ({ ...c, notes: [...c.notes] }));
    onChange([...bars, clone.length ? clone : [{ notes: ['c4', 'e4', 'g4'] }]]);
    setSelectedBar(bars.length);
  };

  return (
    <div className="nodrag flex w-72 flex-col gap-2.5 px-3 pt-0.5 pb-3">
      <div
        className="grid grid-cols-4 gap-1.5"
        role="group"
        aria-label="Chord bars"
      >
        {bars.map((bar, index) => {
          const active = activeBar === index;
          const names = bar.map((chord) => detectChordName(chord.notes));
          return (
            <div key={index} className="group relative">
              <button
                type="button"
                aria-label={`Bar ${index + 1}: ${names.join(' ')}`}
                aria-pressed={active}
                onClick={() => setSelectedBar(index)}
                className={cn(
                  'flex min-h-12 w-full flex-col items-center justify-center rounded-md border px-1 py-1 font-mono transition-colors',
                  active
                    ? 'border-primary/60 bg-primary/12 text-foreground ring-1 ring-primary/25'
                    : 'border-border/70 bg-muted/35 text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                {names.slice(0, 2).map((name, i) => (
                  <span
                    key={i}
                    className={cn(
                      'w-full truncate text-center leading-tight',
                      i === 0
                        ? 'text-[11px] font-semibold text-foreground'
                        : 'text-[10px] text-muted-foreground',
                    )}
                  >
                    {name}
                    {i === 1 && names.length > 2 ? '…' : ''}
                  </span>
                ))}
              </button>
              {bars.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove bar ${index + 1}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeBar(index);
                  }}
                  className="absolute -top-1.5 -right-1.5 hidden size-4 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:text-foreground group-hover:flex"
                >
                  <X className="size-2.5" />
                </button>
              )}
            </div>
          );
        })}
        {bars.length < 16 && (
          <button
            type="button"
            aria-label="Add bar"
            onClick={addBar}
            className="flex min-h-12 items-center justify-center rounded-md border border-dashed border-border/70 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
          >
            <Plus className="size-3.5" />
          </button>
        )}
      </div>

      {currentBar.length > 0 && (
        <div className="flex flex-col gap-1.5 font-mono text-[11px]">
          {currentBar.map((chord, idx) => (
            <div
              key={idx}
              className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/30 px-2 py-1"
            >
              <span className="min-w-11 font-semibold text-foreground">
                {detectChordName(chord.notes)}
              </span>
              <input
                aria-label={`Bar ${activeBar + 1} chord ${idx + 1} notes`}
                value={chord.notes.join(',')}
                onChange={(event) => {
                  const notes = event.target.value
                    .split(',')
                    .map((n) => n.trim())
                    .filter(Boolean);
                  if (!notes.length) return;
                  updateBar(
                    activeBar,
                    currentBar.map((c, i) =>
                      i === idx ? { ...c, notes } : c,
                    ),
                  );
                }}
                className="nodrag nopan min-w-0 flex-1 bg-transparent text-[10px] text-muted-foreground outline-none focus:text-foreground"
              />
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-1.5 font-mono text-[11px]">
        <button
          type="button"
          onClick={() => updateBar(activeBar, transposeBar(currentBar, -1))}
          className="h-7 flex-1 rounded border border-border/70 bg-muted/40 px-2 text-foreground hover:bg-muted"
        >
          −1 st
        </button>
        <button
          type="button"
          onClick={() => updateBar(activeBar, transposeBar(currentBar, 1))}
          className="h-7 flex-1 rounded border border-border/70 bg-muted/40 px-2 text-foreground hover:bg-muted"
        >
          +1 st
        </button>
        <button
          type="button"
          onClick={() => onChange(bars.map((bar) => transposeBar(bar, -1)))}
          className="h-7 rounded border border-border/70 bg-muted/40 px-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          All −
        </button>
        <button
          type="button"
          onClick={() => onChange(bars.map((bar) => transposeBar(bar, 1)))}
          className="h-7 rounded border border-border/70 bg-muted/40 px-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          All +
        </button>
      </div>
    </div>
  );
}

export function ChordNode({
  values: data,
  onChange,
}: CustomControlsProps<ChordData>) {
  const [selectedStep, setSelectedStep] = useState(0);

  if (data.chordBars?.length) {
    return (
      <PitchedChordControls
        bars={data.chordBars}
        onChange={(chordBars) => onChange({ chordBars })}
      />
    );
  }

  const steps = chordProgression(data);
  const activeStep = Math.min(selectedStep, Math.max(0, steps.length - 1));
  const { scaleType, degrees, chordName } = chordLabels(data);
  const selectedKey = data.selectedKey ?? DEFAULTS.selectedKey;
  const octave = data.octave ?? DEFAULTS.octave;
  const complexity = data.chordComplexity ?? 'triad';

  const setSteps = (next: number[]) =>
    onChange({ chordProgression: next, chordNotes: undefined });

  const setStepDegree = (degree: number) => {
    const next = steps.map((value, index) =>
      index === activeStep ? degree : value,
    );
    setSteps(next);
  };

  const addStep = () => {
    if (steps.length >= 8) return;
    const next = [...steps, steps[steps.length - 1] ?? 0];
    setSteps(next);
    setSelectedStep(next.length - 1);
  };

  const removeStep = (index: number) => {
    if (steps.length <= 1) return;
    const next = steps.filter((_, i) => i !== index);
    setSteps(next);
    setSelectedStep(Math.min(activeStep, next.length - 1));
  };

  return (
    <div className="nodrag flex w-68 flex-col gap-2.5 px-3 pt-0.5 pb-3">
      <div
        className="grid grid-cols-4 gap-1.5"
        role="group"
        aria-label="Chord progression"
      >
        {steps.map((degree, index) => {
          const active = activeStep === index;
          return (
            <div key={index} className="group relative">
              <button
                type="button"
                aria-label={`Chord step ${index + 1}: ${chordName(degree)}`}
                aria-pressed={active}
                onClick={() => setSelectedStep(index)}
                className={cn(
                  'flex h-12 w-full flex-col items-center justify-center rounded-md border font-mono transition-colors',
                  active
                    ? 'border-primary/60 bg-primary/12 text-foreground ring-1 ring-primary/25'
                    : 'border-border/70 bg-muted/35 text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                <span className="text-[9px] opacity-65">
                  {degrees[degree] ?? degree + 1}
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {chordName(degree)}
                </span>
              </button>
              {steps.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove step ${index + 1}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeStep(index);
                  }}
                  className="absolute -top-1.5 -right-1.5 hidden size-4 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:text-foreground group-hover:flex"
                >
                  <X className="size-2.5" />
                </button>
              )}
            </div>
          );
        })}
        {steps.length < 8 && (
          <button
            type="button"
            aria-label="Add chord step"
            onClick={addStep}
            className="flex h-12 items-center justify-center rounded-md border border-dashed border-border/70 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
          >
            <Plus className="size-3.5" />
          </button>
        )}
      </div>

      <div
        className="grid grid-cols-7 gap-1"
        role="group"
        aria-label="Chord degree"
      >
        {degrees.map((_, degree) => {
          const active = steps[activeStep] === degree;
          return (
            <button
              key={degree}
              type="button"
              aria-pressed={active}
              onClick={() => setStepDegree(degree)}
              className={cn(
                'h-8 rounded border font-mono text-[10px] font-medium transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {chordName(degree)}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 font-mono text-[11px]">
        <select
          aria-label="Key"
          value={selectedKey}
          onChange={(event) => onChange({ selectedKey: event.target.value })}
          className="nodrag nopan h-7 flex-1 rounded border border-border/70 bg-muted/40 px-1.5 text-foreground outline-none"
        >
          {KEY_OPTIONS.map((key) => (
            <option key={key.value} value={key.value}>
              {key.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Toggle scale"
          onClick={() =>
            onChange({ scaleType: scaleType === 'major' ? 'minor' : 'major' })
          }
          className="h-7 rounded border border-border/70 bg-muted/40 px-2 text-foreground hover:bg-muted"
        >
          {scaleType === 'major' ? 'Maj' : 'Min'}
        </button>
        <select
          aria-label="Voicing"
          value={complexity}
          onChange={(event) =>
            onChange({
              chordComplexity: event.target
                .value as ChordData['chordComplexity'],
              chordNotes: undefined,
            })
          }
          className="nodrag nopan h-7 rounded border border-border/70 bg-muted/40 px-1.5 text-foreground outline-none"
        >
          <option value="triad">3rd</option>
          <option value="seventh">7th</option>
          <option value="ninth">9th</option>
        </select>
        <select
          aria-label="Octave"
          value={octave}
          onChange={(event) => onChange({ octave: Number(event.target.value) })}
          className="nodrag nopan h-7 w-12 rounded border border-border/70 bg-muted/40 px-1 text-center text-foreground outline-none"
        >
          {[2, 3, 4, 5, 6].map((oct) => (
            <option key={oct} value={oct}>
              {oct}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
