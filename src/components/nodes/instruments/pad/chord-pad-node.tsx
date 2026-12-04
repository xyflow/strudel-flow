import { useEffect, useState } from 'react';
import { ChevronDown, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import type { CustomControlsProps } from '../../types';
import {
  CHORD_QUALITIES,
  CHORD_ROOTS,
  chordSymbolToPcs,
  resolveChordList,
  splitChordSymbol,
  type ChordPadData,
} from './chords';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getSchedulerNow } from '@/lib/strudel/compiler';
import { useAppStore } from '@/store/app-store';
import { cn } from '@/lib/utils';

const REST_VALUE = '__rest__';
const MAJ_VALUE = '__maj__';

export function ChordPadNode({
  values: data,
  onChange,
  isPlaying,
  isMuted,
}: CustomControlsProps<ChordPadData>) {
  const chords = resolveChordList(data);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activeBar, setActiveBar] = useState(-1);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const safeIdx = Math.min(selectedIdx, chords.length - 1);
  const currentChord = chords[safeIdx] ?? 'CM7';
  const { root, quality } = splitChordSymbol(currentChord);
  const hasCustomQuality =
    root !== '~' && !CHORD_QUALITIES.some((q) => q.value === quality);

  useEffect(() => {
    if (!isPlaying || isMuted) {
      setActiveBar(-1);
      return;
    }
    let rafId: number;
    const tick = () => {
      const now = getSchedulerNow();
      setActiveBar(now > 0 ? Math.floor(now) % chords.length : -1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [chords.length, isPlaying, isMuted]);

  const updateChord = (idx: number, nextSymbol: string) => {
    const next = chords.map((item, i) => (i === idx ? nextSymbol : item));
    onChange({ chords: next });
    if (nextSymbol !== '~' && !isMuted) {
      useAppStore.getState().ensurePlaying();
    }
  };

  const handleRootChange = (nextRoot: string) => {
    if (nextRoot === REST_VALUE) {
      updateChord(safeIdx, '~');
      return;
    }
    const nextQuality = root === '~' ? '' : quality;
    updateChord(safeIdx, `${nextRoot}${nextQuality}`);
  };

  const handleQualityChange = (nextVal: string) => {
    const nextQuality = nextVal === MAJ_VALUE ? '' : nextVal;
    const activeRoot = root === '~' ? 'C' : root;
    updateChord(safeIdx, `${activeRoot}${nextQuality}`);
  };

  const handleBarsChange = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(16, nextCount));
    if (clamped === chords.length) return;
    const next =
      clamped > chords.length
        ? [
            ...chords,
            ...Array.from(
              { length: clamped - chords.length },
              (_, i) => chords[(chords.length + i) % chords.length] ?? 'CM7',
            ),
          ]
        : chords.slice(0, clamped);
    onChange({ chords: next });
    if (safeIdx >= clamped) setSelectedIdx(clamped - 1);
  };

  return (
    <div className="flex w-80 flex-col gap-2.5 rounded-lg bg-card p-3 text-card-foreground">
      <div className="nodrag grid grid-cols-4 gap-1.5">
        {chords.map((symbol, idx) => {
          const isSelected = idx === safeIdx;
          const isCurrent = idx === activeBar;
          const pcs = chordSymbolToPcs(symbol);
          return (
            <button
              key={idx}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedIdx(idx);
                if (symbol !== '~' && !isMuted) {
                  useAppStore.getState().ensurePlaying();
                }
              }}
              className={cn(
                'flex flex-col items-center gap-2 rounded-lg border px-1.5 pt-2.5 pb-2 transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                isSelected
                  ? 'border-primary/70 bg-primary/14 text-foreground'
                  : 'border-border/70 bg-muted/45 text-foreground/90 hover:border-muted-foreground/40 hover:bg-muted/75',
                isCurrent && 'ring-1 ring-primary',
              )}
            >
              <span className="max-w-full truncate font-mono text-xs font-semibold">
                {symbol || '~'}
              </span>
              <div
                aria-hidden="true"
                className="grid w-full grid-cols-6 gap-[2px] px-0.5"
              >
                {Array.from({ length: 12 }, (_, pc) => (
                  <span
                    key={pc}
                    className={cn(
                      'h-1 rounded-[2px] transition-colors',
                      pcs.has(pc)
                        ? 'bg-primary'
                        : 'bg-muted-foreground/20',
                    )}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      <div className="nodrag grid grid-cols-2 gap-1.5">
        <Select
          value={root === '~' ? REST_VALUE : root}
          onValueChange={handleRootChange}
        >
          <SelectTrigger
            size="sm"
            aria-label="Chord root"
            className="nodrag w-full bg-background/60 font-mono text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="nodrag font-mono text-xs">
            {CHORD_ROOTS.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
              </SelectItem>
            ))}
            <SelectItem value={REST_VALUE}>~ Rest</SelectItem>
          </SelectContent>
        </Select>

        <Select
          disabled={root === '~'}
          value={quality === '' ? MAJ_VALUE : quality}
          onValueChange={handleQualityChange}
        >
          <SelectTrigger
            size="sm"
            aria-label="Chord quality"
            className="nodrag w-full bg-background/60 font-mono text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="nodrag font-mono text-xs">
            {hasCustomQuality && (
              <SelectItem value={quality}>{quality}</SelectItem>
            )}
            {CHORD_QUALITIES.map((q) => (
              <SelectItem
                key={q.value || MAJ_VALUE}
                value={q.value || MAJ_VALUE}
              >
                {q.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="w-full font-sans tracking-normal">
        <button
          type="button"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((prev) => !prev)}
          className="nodrag flex w-full items-center justify-between gap-2 rounded-md py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="size-3.5 shrink-0" />
            <span className="text-[11px]">
              {chords.length} {chords.length === 1 ? 'bar' : 'bars'}
              {data.offset?.trim() ? ' · offset' : ''}
            </span>
          </span>
          <ChevronDown
            className={`size-4 shrink-0 transition-transform duration-200 ${settingsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {settingsOpen && (
          <div className="nodrag mt-1.5 flex flex-col gap-2.5 border-t border-border/70 pt-2.5 pb-0.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-muted-foreground">
                Bars
              </span>
              <div className="flex h-9 items-center gap-1 rounded-md border border-border bg-background/60 p-1">
                <button
                  type="button"
                  aria-label="Decrease bars"
                  disabled={chords.length <= 1}
                  onClick={() => handleBarsChange(chords.length - 1)}
                  className="nodrag grid size-7 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35"
                >
                  <Minus className="size-3.5" />
                </button>
                <span className="min-w-7 text-center font-mono text-xs font-medium tabular-nums">
                  {chords.length}
                </span>
                <button
                  type="button"
                  aria-label="Increase bars"
                  disabled={chords.length >= 16}
                  onClick={() => handleBarsChange(chords.length + 1)}
                  className="nodrag grid size-7 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="chord-offset-input"
                className="text-[11px] font-medium text-muted-foreground"
              >
                Offset
              </label>
              <input
                id="chord-offset-input"
                type="text"
                placeholder="e.g. <0 0 0 2>"
                value={data.offset ?? ''}
                onChange={(event) =>
                  onChange({ offset: event.target.value || undefined })
                }
                className="nodrag nopan h-8 w-44 rounded-md border border-border/70 bg-background/60 px-2 font-mono text-[11px] text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-primary/50"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
