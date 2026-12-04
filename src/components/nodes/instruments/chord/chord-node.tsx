import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { CustomControlsProps } from '../../types';
import { getSchedulerNow } from '@/lib/strudel/compiler';
import { useAppStore } from '@/store/app-store';
import {
  detectChordName,
  legacyToChordBars,
  midiToNoteName,
  parsePitchMidi,
  type ChordData,
  type PitchedChordBar,
} from './chord';
import { cn } from '@/lib/utils';

const PITCH_NAMES = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];
const SHARPS = new Set([1, 3, 6, 8, 10]);

function PitchWheel({
  notes,
  defaultOctave,
  onCycleOctave,
  onTogglePitchClass,
}: {
  notes: string[];
  defaultOctave: number;
  onCycleOctave: () => void;
  onTogglePitchClass: (pc: number) => void;
}) {
  const midis = notes
    .map(parsePitchMidi)
    .filter((m): m is number => m !== null)
    .sort((a, b) => a - b);
  const activePcs = [...new Set(midis.map((m) => ((m % 12) + 12) % 12))].sort(
    (a, b) => a - b,
  );
  const bassPc = midis.length ? ((midis[0] % 12) + 12) % 12 : -1;

  const cx = 110;
  const cy = 110;
  const r = 82;
  const pt = (pc: number) => {
    const angle = (pc / 12) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const;
  };

  const polyPoints = activePcs
    .map((pc) => {
      const [x, y] = pt(pc);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="relative flex items-center justify-center py-1">
      <button
        type="button"
        onClick={onCycleOctave}
        title="Click to cycle octave for new notes"
        className="nodrag absolute top-0 right-0 rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        oct {defaultOctave}
      </button>

      <svg
        viewBox="0 0 220 220"
        className="nodrag nopan size-52 select-none overflow-visible"
        role="group"
        aria-label="Chord pitch wheel"
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          className="stroke-border"
          strokeWidth="1.2"
          strokeDasharray="2 3"
        />
        <circle
          cx={cx}
          cy={cy}
          r="42"
          className="fill-muted/35 stroke-border"
          strokeWidth="1"
        />
        {activePcs.length >= 2 && (
          <polygon
            points={polyPoints}
            className="fill-primary/20 stroke-primary"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
        <text
          x={cx}
          y={cy + 3}
          textAnchor="middle"
          className="fill-foreground font-mono text-[16px] font-bold"
        >
          {detectChordName(notes)}
        </text>
        <text
          x={cx}
          y={cy + 17}
          textAnchor="middle"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          {activePcs.length
            ? activePcs.map((pc) => PITCH_NAMES[pc]).join(' · ')
            : 'click notes'}
        </text>

        {PITCH_NAMES.map((label, pc) => {
          const [x, y] = pt(pc);
          const on = activePcs.includes(pc);
          const isBass = pc === bassPc;
          const isSharp = SHARPS.has(pc);
          return (
            <g
              key={pc}
              role="button"
              tabIndex={0}
              aria-label={`Toggle ${label}`}
              aria-pressed={on}
              onClick={() => onTogglePitchClass(pc)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onTogglePitchClass(pc);
                }
              }}
              className="cursor-pointer outline-none"
            >
              <circle
                cx={x}
                cy={y}
                r={on ? 15 : 13}
                className={cn(
                  'transition-colors',
                  on
                    ? 'fill-primary stroke-primary'
                    : isSharp
                      ? 'fill-background stroke-border hover:stroke-primary/60'
                      : 'fill-card stroke-border hover:stroke-primary/60',
                )}
                strokeWidth={isBass && on ? 2.5 : on ? 1.8 : 1}
              />
              <text
                x={x}
                y={y + 3.5}
                textAnchor="middle"
                className={cn(
                  'pointer-events-none font-mono',
                  on
                    ? 'fill-primary-foreground text-[10px] font-bold'
                    : 'fill-muted-foreground text-[9px] font-medium',
                )}
              >
                {label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ChordNode({
  values: data,
  onChange,
  isPlaying,
  isMuted,
}: CustomControlsProps<ChordData>) {
  const bars = legacyToChordBars(data);
  const [selectedBar, setSelectedBar] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [defaultOctave, setDefaultOctave] = useState(4);
  const [playingBar, setPlayingBar] = useState(-1);

  useEffect(() => {
    if (!isPlaying || isMuted || bars.length === 0) {
      setPlayingBar(-1);
      return;
    }
    let rafId = 0;
    const tick = () => {
      const now = getSchedulerNow();
      setPlayingBar(now > 0 ? Math.floor(now) % bars.length : -1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [bars.length, isPlaying, isMuted]);

  const barIdx = Math.min(selectedBar, Math.max(0, bars.length - 1));
  const currentBar = bars[barIdx] ?? [{ notes: [] }];
  const slotIdx = Math.min(selectedSlot, Math.max(0, currentBar.length - 1));
  const currentChord = currentBar[slotIdx] ?? { notes: [] };

  const commitBars = (nextBars: PitchedChordBar[]) => {
    onChange({
      chordBars: nextBars,
      chordProgression: undefined,
      chordNotes: undefined,
    });
  };

  const togglePitchClass = (pc: number) => {
    const parsed = currentChord.notes
      .map((raw) => ({ raw, midi: parsePitchMidi(raw) }))
      .filter((item): item is { raw: string; midi: number } => item.midi !== null);

    const hasPc = parsed.some((item) => ((item.midi % 12) + 12) % 12 === pc);
    let nextNotes: string[];
    if (hasPc) {
      nextNotes = parsed
        .filter((item) => ((item.midi % 12) + 12) % 12 !== pc)
        .map((item) => item.raw);
    } else {
      const addedMidi = (defaultOctave + 1) * 12 + pc;
      nextNotes = [
        ...parsed,
        { raw: midiToNoteName(addedMidi), midi: addedMidi },
      ]
        .sort((a, b) => a.midi - b.midi)
        .map((item) => item.raw);
    }

    const nextBars = bars.map((bar, bi) =>
      bi !== barIdx
        ? bar
        : bar.map((chord, si) =>
            si !== slotIdx ? chord : { ...chord, notes: nextNotes },
          ),
    );
    commitBars(nextBars);
    if (!hasPc && !isMuted) {
      useAppStore.getState().ensurePlaying();
    }
  };

  const addBar = () => {
    if (bars.length >= 16) return;
    const clone = currentBar.map((c) => ({ ...c, notes: [...c.notes] }));
    commitBars([...bars, clone]);
    setSelectedBar(bars.length);
    setSelectedSlot(0);
  };

  const removeBar = (index: number) => {
    if (bars.length <= 1) return;
    const next = bars.filter((_, i) => i !== index);
    commitBars(next);
    setSelectedBar(Math.min(barIdx, next.length - 1));
    setSelectedSlot(0);
  };

  return (
    <div className="nodrag flex w-76 flex-col gap-2 px-3 pt-0.5 pb-3">
      <div
        className="grid grid-cols-4 gap-1.5"
        role="group"
        aria-label="Chord progression"
      >
        {bars.map((bar, bi) => {
          const isBarSelected = bi === barIdx;
          const isBarPlaying = bi === playingBar;
          return (
            <div
              key={bi}
              className={cn(
                'group relative flex h-9 items-center gap-0.5 rounded-md border p-0.5 font-mono transition-colors',
                isBarSelected
                  ? 'border-primary/60 bg-primary/10 ring-1 ring-primary/20'
                  : 'border-border/70 bg-muted/35 hover:bg-muted/70',
                isBarPlaying && 'border-primary',
              )}
            >
              {bar.map((chord, si) => {
                const active = isBarSelected && si === slotIdx;
                return (
                  <button
                    key={si}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedBar(bi);
                      setSelectedSlot(si);
                    }}
                    className={cn(
                      'h-full flex-1 truncate rounded px-0.5 text-center leading-tight transition-colors',
                      bar.length > 1 ? 'text-[10px]' : 'text-[11px]',
                      active
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-foreground hover:bg-muted',
                    )}
                  >
                    {detectChordName(chord.notes)}
                  </button>
                );
              })}
              {bars.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove bar ${bi + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeBar(bi);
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
            aria-label="Add chord"
            onClick={addBar}
            className="flex h-9 items-center justify-center rounded-md border border-dashed border-border/70 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
          >
            <Plus className="size-3.5" />
          </button>
        )}
      </div>

      <PitchWheel
        notes={currentChord.notes}
        defaultOctave={defaultOctave}
        onCycleOctave={() => setDefaultOctave((oct) => (oct >= 5 ? 2 : oct + 1))}
        onTogglePitchClass={togglePitchClass}
      />
    </div>
  );
}
