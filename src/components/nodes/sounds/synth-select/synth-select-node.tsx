import type { CustomControlsProps } from '../../types';
import type { VoiceData } from './synth-select';
import { DEFAULT_SOUND } from './synth-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { DRUM_CATEGORIES, SYNTH_CATEGORIES } from '@/data/sounds';
import { cn } from '@/lib/utils';
import { soundMap } from '@strudel/web';
import { useEffect, useMemo, useState } from 'react';
import { signals } from '@/lib/strudel/calls';
import { CategorySelectItems } from './category-select-items';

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

const ALL_CATEGORIES = [...DRUM_CATEGORIES, ...SYNTH_CATEGORIES];
const CATEGORIZED_SET = new Set([
  ...waveforms.map((w) => w.value),
  ...ALL_CATEGORIES.flatMap((c) => c.options),
]);

export function SynthSelectNode({
  values: data,
  onChange,
}: CustomControlsProps<VoiceData>) {
  const sound = data.signal
    ? data.signal === 'tri'
      ? 'triangle'
      : data.signal === 'saw'
        ? 'sawtooth'
        : data.signal
    : data.sound || DEFAULT_SOUND;
  const [available, setAvailable] = useState<string[]>([]);

  useEffect(
    () => soundMap.subscribe((sounds) => setAvailable(Object.keys(sounds).sort())),
    [],
  );

  const extraOptions = useMemo(() => {
    const source = data.signal ? signals : available;
    return source.filter((name) => !CATEGORIZED_SET.has(name) && name !== sound);
  }, [available, data.signal, sound]);

  const baseToken = useMemo(() => {
    const match = /[a-zA-Z_][\w-]*/.exec(sound);
    return match ? match[0] : sound;
  }, [sound]);

  const selectValue = sound || '';

  const handleSoundChange = (value: string) => {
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
  };

  const handleSelectChange = (picked: string) => {
    handleSoundChange(picked);
  };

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
              onClick={() => handleSoundChange(wave.value)}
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
                onClick={() => handleSoundChange(drum.value)}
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
        <Select value={selectValue} onValueChange={handleSelectChange}>
          <SelectTrigger
            size="sm"
            aria-label="Choose sound"
            className="h-8 w-8 shrink-0 justify-center rounded-none border-0 border-l border-border/60 bg-transparent px-0 text-muted-foreground shadow-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-0"
          />
          <SelectContent align="end" className="max-h-72">
            {sound && !CATEGORIZED_SET.has(sound) && (
              <SelectItem value={sound}>{sound}</SelectItem>
            )}
            {baseToken &&
              baseToken !== sound &&
              !CATEGORIZED_SET.has(baseToken) && (
                <SelectItem value={baseToken}>{baseToken}</SelectItem>
              )}
            {waveforms
              .filter(
                (wave) =>
                  !ALL_CATEGORIES.some((category) =>
                    category.options.includes(wave.value),
                  ),
              )
              .map((wave) => (
                <SelectItem key={wave.value} value={wave.value}>
                  {wave.label}
                </SelectItem>
              ))}
            <CategorySelectItems categories={ALL_CATEGORIES} />
            {extraOptions.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
