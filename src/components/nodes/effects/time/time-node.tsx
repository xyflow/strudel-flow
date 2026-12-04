import type { CustomControlsProps } from '../../types';
import { ParameterKnob } from '../../shared/parameter-knob';
import { DEFAULTS, type TimeData, type TimeDirection } from './time';

const DIRECTIONS: { value: TimeDirection; label: string }[] = [
  { value: 'forward', label: 'Forward' },
  { value: 'reverse', label: 'rev' },
  { value: 'pingpong', label: 'palindrome' },
];

export function TimeNode({ values: data, onChange }: CustomControlsProps<TimeData>) {
  const direction = data.direction ?? DEFAULTS.direction;
  const rate = Number(data.rate ?? DEFAULTS.rate);
  const lateOffset = Number(data.lateOffset ?? DEFAULTS.lateOffset);

  return (
    <div className="space-y-4 px-4 pt-1 pb-5">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <label className="flex flex-col gap-2 text-xs text-muted-foreground">
          Direction
          <select
            className="nodrag rounded border border-input bg-background p-2 text-foreground"
            value={direction}
            onChange={(event) =>
              onChange({ direction: event.target.value as TimeDirection })
            }
          >
            {DIRECTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <ParameterKnob
          label="fast"
          value={Number.isFinite(rate) ? rate : DEFAULTS.rate}
          min={0.125}
          max={8}
          step={0.125}
          format={(value) => `${Number(value.toFixed(2))}×`}
          onChange={(value) => onChange({ rate: value })}
        />
        <ParameterKnob
          label="late"
          value={Number.isFinite(lateOffset) ? lateOffset : DEFAULTS.lateOffset}
          min={0}
          max={1}
          step={0.01}
          format={(value) => `${Number(value.toFixed(2))}`}
          onChange={(value) => onChange({ lateOffset: value })}
        />
      </div>
    </div>
  );
}
