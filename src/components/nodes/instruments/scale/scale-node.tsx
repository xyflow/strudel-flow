import { Minus, Plus } from 'lucide-react';
import type { CustomControlsProps } from '../../define-node';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { KEY_OPTIONS, SCALE_TYPE_OPTIONS } from '@/data/sounds';
import { DEFAULTS, type ScaleData } from './scale';

const fieldLabel = 'text-[11px] font-medium text-muted-foreground';
const fieldTrigger =
  'nodrag h-9! w-full rounded-md border-border bg-background/60 px-2.5 text-xs font-medium tracking-normal hover:border-primary/50 dark:bg-background/40 dark:hover:bg-background/60';
const optionStyle =
  'rounded-md py-1.5 text-xs tracking-normal data-[state=checked]:bg-primary/10 data-[state=checked]:text-foreground';

export function ScaleNode({
  values: data,
  onChange,
}: CustomControlsProps<ScaleData>) {
  const selectedKey = data.selectedKey || DEFAULTS.selectedKey;
  const selectedScaleType =
    data.selectedScaleType || DEFAULTS.selectedScaleType;
  const octave = data.octave ?? DEFAULTS.octave;

  return (
    <div className="nodrag flex w-60 flex-col gap-2.5 px-3 pt-0.5 pb-3 font-sans tracking-normal">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <div className={fieldLabel}>Key</div>
          <Select
            value={selectedKey}
            onValueChange={(key) => onChange({ selectedKey: key })}
          >
            <SelectTrigger aria-label="Key" className={fieldTrigger}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="font-sans tracking-normal">
              {KEY_OPTIONS.map((key) => (
                <SelectItem
                  key={key.value}
                  value={key.value}
                  className={optionStyle}
                >
                  {key.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <div className={fieldLabel}>Octave</div>
          <div className="flex h-9 items-center justify-between rounded-md border border-border bg-background/60 p-1">
            <button
              type="button"
              aria-label="Decrease octave"
              disabled={octave <= 1}
              onClick={() => onChange({ octave: Math.max(1, octave - 1) })}
              className="nodrag grid size-7 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35"
            >
              <Minus className="size-3.5" />
            </button>
            <span className="min-w-6 text-center font-mono text-xs font-medium tabular-nums">
              {octave}
            </span>
            <button
              type="button"
              aria-label="Increase octave"
              disabled={octave >= 8}
              onClick={() => onChange({ octave: Math.min(8, octave + 1) })}
              className="nodrag grid size-7 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <div className={fieldLabel}>Scale</div>
        <Select
          value={selectedScaleType}
          onValueChange={(scale) => onChange({ selectedScaleType: scale })}
        >
          <SelectTrigger aria-label="Scale" className={fieldTrigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-72 font-sans tracking-normal">
            {SCALE_TYPE_OPTIONS.map((scale) => (
              <SelectItem
                key={scale.value}
                value={scale.value}
                className={optionStyle}
              >
                {scale.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
