import { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { soundMap } from '@strudel/web';
import type { CustomControlsProps } from '../../types';
import type { VoiceData } from './synth-select';
import { DEFAULT_SOUND } from './synth-select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { DRUM_CATEGORIES, SYNTH_CATEGORIES } from '@/data/sounds';
import { signals } from '@/lib/strudel/calls';
import { useAppStore } from '@/store/app-store';
import { cn } from '@/lib/utils';

const waveforms = [
  { value: 'sine', label: 'Sine', path: 'M2 16 C8 2 12 2 18 16 S28 30 34 16' },
  { value: 'triangle', label: 'Triangle', path: 'M2 23 L10 9 L26 23 L34 9' },
  { value: 'sawtooth', label: 'Saw', path: 'M2 23 L17 9 L17 23 L32 9 L32 23' },
  {
    value: 'square',
    label: 'Square',
    path: 'M2 23 L2 9 L18 9 L18 23 L34 23 L34 9',
  },
];

const drumPresets = [
  { value: 'bd', label: 'Kick' },
  { value: 'sd', label: 'Snare' },
  { value: 'hh', label: 'Hat' },
  { value: 'cp', label: 'Clap' },
];

type SoundTab = 'all' | 'drums' | 'synths' | 'fx' | 'samples';

const SYNTH_GROUPS = SYNTH_CATEGORIES.filter((c) => c.label !== 'FX & Other');
const FX_GROUPS = SYNTH_CATEGORIES.filter((c) => c.label === 'FX & Other');
const KNOWN_SOUNDS = new Set([
  ...waveforms.map((w) => w.value),
  ...DRUM_CATEGORIES.flatMap((c) => c.options),
  ...SYNTH_CATEGORIES.flatMap((c) => c.options),
]);

export function SynthSelectNode({
  values: data,
  onChange,
  isMuted,
}: CustomControlsProps<VoiceData>) {
  const sound = data.signal
    ? data.signal === 'tri'
      ? 'triangle'
      : data.signal === 'saw'
        ? 'sawtooth'
        : data.signal
    : data.sound || DEFAULT_SOUND;

  const [available, setAvailable] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SoundTab>('all');

  useEffect(
    () => soundMap.subscribe((sounds) => setAvailable(Object.keys(sounds).sort())),
    [],
  );

  const { gmSounds, extraSamples } = useMemo(() => {
    const gm: string[] = [];
    const extra: string[] = [];
    for (const name of available) {
      if (KNOWN_SOUNDS.has(name)) continue;
      if (name.startsWith('gm_')) {
        gm.push(name);
      } else if (!/^[A-Z][A-Za-z0-9-]+_/.test(name)) {
        extra.push(name);
      }
    }
    return { gmSounds: gm, extraSamples: extra };
  }, [available]);

  const loadedSamples = useMemo(
    () => [...extraSamples, ...gmSounds],
    [extraSamples, gmSounds],
  );

  const handleSoundChange = (value: string, autoPlay = false) => {
    if (data.signal) {
      onChange({
        signal:
          value === 'triangle'
            ? 'tri'
            : value === 'sawtooth'
              ? 'saw'
              : value,
      });
    } else {
      onChange({ sound: value });
    }
    if (autoPlay && value.trim() && !isMuted) {
      useAppStore.getState().ensurePlaying();
    }
  };

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filterOpts = (opts: string[]) =>
      q ? opts.filter((o) => o.toLowerCase().includes(q)) : opts;

    if (data.signal) {
      const opts = filterOpts(signals);
      return opts.length ? [{ label: 'Signals', options: opts }] : [];
    }

    const raw: { label: string; options: string[] }[] = [];
    if (tab === 'all' || tab === 'drums') {
      raw.push(...DRUM_CATEGORIES);
    }
    if (tab === 'all' || tab === 'synths') {
      raw.push({
        label: 'Waveforms',
        options: waveforms.map((w) => w.value),
      });
      raw.push(...SYNTH_GROUPS);
    }
    if (tab === 'all' || tab === 'samples') {
      if (extraSamples.length > 0) {
        raw.push({ label: 'Loaded Samples', options: extraSamples });
      }
      if (gmSounds.length > 0 && (tab === 'samples' || q.length > 0)) {
        raw.push({ label: 'GM Instruments', options: gmSounds });
      }
    }
    if (tab === 'all' || tab === 'fx') {
      raw.push(...FX_GROUPS);
    }

    return raw
      .map((group) => {
        const matched = filterOpts(group.options);
        return {
          label: group.label,
          options: q ? matched : matched.slice(0, 60),
          total: matched.length,
        };
      })
      .filter((group) => group.options.length > 0);
  }, [data.signal, extraSamples, gmSounds, query, tab]);

  const firstMatch = groups[0]?.options[0];

  return (
    <div className="nodrag flex w-60 flex-col gap-2 px-3 pt-0.5 pb-3">
      <div className="grid grid-cols-4 gap-1">
        {waveforms.map((wave) => {
          const active = sound === wave.value;
          return (
            <button
              key={wave.value}
              type="button"
              aria-label={wave.label}
              title={wave.label}
              aria-pressed={active}
              onClick={() => handleSoundChange(wave.value, true)}
              className={cn(
                'grid h-9 place-items-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                active
                  ? 'border-primary/40 bg-primary/12 text-primary'
                  : 'border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted/80 hover:text-foreground',
              )}
            >
              <svg
                viewBox="0 0 36 32"
                className="h-5 w-6 fill-none stroke-current stroke-[1.75]"
                aria-hidden
              >
                <path d={wave.path} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          );
        })}
      </div>

      {!data.signal && (
        <div className="grid grid-cols-4 gap-1">
          {drumPresets.map((drum) => {
            const active = sound === drum.value;
            return (
              <button
                key={drum.value}
                type="button"
                aria-pressed={active}
                onClick={() => handleSoundChange(drum.value, true)}
                className={cn(
                  'h-8 rounded-md border text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                  active
                    ? 'border-primary/40 bg-primary/12 text-primary'
                    : 'border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted/80 hover:text-foreground',
                )}
              >
                {drum.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center overflow-hidden rounded-md border border-border/70 bg-muted/35 focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/25">
        <input
          aria-label="Sound"
          placeholder="sound..."
          value={sound}
          onChange={(event) => handleSoundChange(event.target.value)}
          className="nodrag nopan h-8 min-w-0 flex-1 bg-transparent px-2.5 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
        />
        <Popover
          open={open}
          onOpenChange={(nextOpen) => {
            setOpen(nextOpen);
            if (nextOpen) setQuery('');
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Browse sounds"
              title="Browse sounds"
              className="nodrag grid h-8 w-8 shrink-0 place-items-center border-l border-border/60 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              <Search className="size-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={8}
            className="nodrag nowheel w-72 overflow-hidden rounded-lg p-0 shadow-lg"
          >
            <div className="border-b border-border/70 p-2">
              <div className="flex items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2">
                <Search className="size-3.5 shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && firstMatch) {
                      event.preventDefault();
                      handleSoundChange(firstMatch, true);
                      setOpen(false);
                    }
                  }}
                  placeholder="Search sounds…"
                  aria-label="Search sounds"
                  className="h-8 min-w-0 flex-1 bg-transparent font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setQuery('')}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>

              {!data.signal && (
                <div className="mt-2 flex gap-1">
                  {(
                    [
                      ['all', 'All'],
                      ['drums', 'Drums'],
                      ['synths', 'Synths'],
                      ['fx', 'FX'],
                      ...(loadedSamples.length > 0
                        ? ([['samples', 'Samples']] as const)
                        : []),
                    ] as [SoundTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={cn(
                        'flex-1 rounded px-1.5 py-1 text-[10px] font-medium transition-colors',
                        tab === id
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted/50 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="max-h-64 overflow-y-auto p-2">
              {groups.length === 0 ? (
                <div className="py-6 text-center font-mono text-xs text-muted-foreground">
                  No sounds matching “{query}”
                </div>
              ) : (
                <div className="space-y-3">
                  {groups.map((group) => (
                    <div key={group.label}>
                      <div className="mb-1 px-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                        {group.label}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {group.options.map((option) => {
                          const active = sound === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() => {
                                handleSoundChange(option, true);
                                setOpen(false);
                              }}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors',
                                active
                                  ? 'border-primary/60 bg-primary/15 text-primary'
                                  : 'border-border/50 bg-muted/35 text-foreground/85 hover:border-primary/40 hover:bg-muted',
                              )}
                            >
                              {active && <Check className="size-2.5" />}
                              <span>{option}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {!data.signal && data.bank !== undefined && (
        <div className="flex items-center overflow-hidden rounded-md border border-border/70 bg-muted/35 focus-within:border-primary/50">
          <span className="border-r border-border/60 bg-muted/70 px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            Bank
          </span>
          <input
            aria-label="Drum bank"
            placeholder="rolandtr808"
            value={data.bank}
            onChange={(event) => onChange({ bank: event.target.value })}
            className="nodrag nopan h-7 min-w-0 flex-1 bg-transparent px-2 font-mono text-[11px] text-foreground outline-none placeholder:text-muted-foreground/60"
          />
          <button
            type="button"
            aria-label="Remove bank"
            onClick={() => onChange({ bank: undefined })}
            className="nodrag px-2 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </div>
      )}
    </div>
  );
}
