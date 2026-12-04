import { useEffect, useRef, useState } from 'react';
import { parse } from 'acorn';
import { soundMap } from '@strudel/web';
import {
  expressionControls,
  replaceExpressionControl,
} from '@/lib/strudel/expression-controls';
import { hasMiniSyntax, parseMiniNotation } from '@/lib/strudel/mini-notation';
import { MiniNotationView } from './mini-notation-view';
import { ParameterKnob } from '../../shared/parameter-knob';
import { callKnobRange } from './call-knob';
import {
  isExpressionValue,
  signals,
  type CallValue,
  type StrudelCall,
} from '@/lib/strudel/calls';
import { KEY_OPTIONS } from '@/data/sounds';

const displayValue = (value: CallValue) =>
  isExpressionValue(value)
    ? value.expression
    : typeof value === 'string'
      ? value
      : JSON.stringify(value);

const isCallValue = (value: unknown): value is CallValue =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value)) ||
  (Array.isArray(value) && value.every(isCallValue));

function ValueInput({
  value,
  onChange,
  label,
}: {
  value: CallValue;
  onChange: (value: CallValue) => void;
  label: string;
}) {
  const [draft, setDraft] = useState(displayValue(value));
  const [error, setError] = useState(false);
  const editing = useRef(false);

  useEffect(() => {
    if (!editing.current) {
      setDraft(displayValue(value));
      setError(false);
    }
  }, [value]);

  if (typeof value === 'boolean') {
    return (
      <input
        type="checkbox"
        aria-label={label}
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
        className="nodrag accent-primary"
      />
    );
  }

  return (
    <input
      aria-label={label}
      aria-invalid={error}
      inputMode={typeof value === 'number' ? 'decimal' : undefined}
      value={draft}
      onFocus={() => {
        editing.current = true;
      }}
      onBlur={() => {
        editing.current = false;
      }}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        try {
          if (isExpressionValue(value)) {
            parse(`(${text})`, { ecmaVersion: 'latest' });
            onChange({ expression: text });
            setError(false);
            return;
          }
          const next: unknown =
            typeof value === 'string' ? text : JSON.parse(text);
          if (
            !isCallValue(next) ||
            (typeof value === 'number' && typeof next !== 'number')
          ) {
            throw new Error();
          }
          onChange(next);
          setError(false);
        } catch {
          setError(true);
        }
      }}
      className="nodrag nopan min-w-0 w-full rounded-md border border-border/70 bg-muted/35 px-2 py-1 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
    />
  );
}

function NumericKnob({
  name,
  label,
  value,
  onChange,
}: {
  name: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [range] = useState(() => callKnobRange(name, value));
  return (
    <ParameterKnob
      label={label}
      value={value}
      min={Math.min(range.min, value)}
      max={Math.max(range.max, value)}
      step={range.step}
      format={(next) => String(Number(next.toFixed(5)))}
      onChange={onChange}
    />
  );
}

function Options({
  value,
  options,
  label,
  onChange,
}: {
  value: string;
  options: string[];
  label: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[10px] text-muted-foreground">
      <span className="uppercase tracking-wider">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="nodrag nopan h-8 max-w-44 rounded-md border border-border/70 bg-muted/40 px-2 text-xs text-foreground outline-none"
      >
        {[...new Set([value, ...options])].map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function BankControl({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [banks, setBanks] = useState<string[]>([]);
  useEffect(
    () =>
      soundMap.subscribe((sounds) =>
        setBanks(
          [
            ...new Set(
              Object.keys(sounds)
                .filter((s) => s.includes('_'))
                .map((s) => s.slice(0, s.indexOf('_'))),
            ),
          ].sort(),
        ),
      ),
    [],
  );
  return <Options label="Bank" value={value} options={banks} onChange={onChange} />;
}

function ArgumentControl({
  name,
  label,
  value,
  onChange,
}: {
  name: string;
  label: string;
  value: CallValue;
  onChange: (value: CallValue) => void;
}) {
  if (typeof value === 'number') {
    return (
      <NumericKnob name={name} label={label} value={value} onChange={onChange} />
    );
  }

  if (typeof value === 'boolean') {
    return (
      <label className="flex items-center gap-2">
        {label}
        <ValueInput label={label} value={value} onChange={onChange} />
      </label>
    );
  }

  if (Array.isArray(value)) {
    return (
      <div className="flex flex-wrap gap-3">
        {value.map((item, idx) => (
          <ArgumentControl
            key={idx}
            name={name}
            label={`${label} ${idx + 1}`}
            value={item}
            onChange={(next) =>
              onChange(value.map((entry, i) => (i === idx ? next : entry)))
            }
          />
        ))}
      </div>
    );
  }

  if (typeof value === 'string') {
    if (name === 'bank' && /^[\w-]+$/.test(value)) {
      return <BankControl value={value} onChange={onChange} />;
    }
    const noteMatch = ['anchor', 'note'].includes(name)
      ? /^([a-gA-G][#b]?)(-?\d)$/.exec(value)
      : null;
    if (noteMatch) {
      return (
        <div className="flex items-end gap-3">
          <Options
            label="Note"
            value={noteMatch[1]}
            options={KEY_OPTIONS.map((k) => k.value)}
            onChange={(key) => onChange(`${key}${noteMatch[2]}`)}
          />
          <NumericKnob
            name="noteOctave"
            label="Octave"
            value={Number(noteMatch[2])}
            onChange={(oct) => onChange(`${noteMatch[1]}${oct}`)}
          />
        </div>
      );
    }
    if (hasMiniSyntax(value) && parseMiniNotation(value)) {
      return <MiniNotationView value={value} onChange={onChange} />;
    }
    return (
      <div className="w-52">
        <ValueInput label={`${label} value`} value={value} onChange={onChange} />
      </div>
    );
  }

  if (isExpressionValue(value)) {
    const controls = expressionControls(value.expression, name);
    if (controls.length > 0) {
      return (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {controls.map((control, idx) =>
            control.kind === 'signal' ? (
              <Options
                key={idx}
                label={control.label}
                value={control.value}
                options={signals}
                onChange={(next) =>
                  onChange({
                    expression: replaceExpressionControl(
                      value.expression,
                      control,
                      next,
                    ),
                  })
                }
              />
            ) : (
              <NumericKnob
                key={`${idx}:${control.name}`}
                name={control.name}
                label={control.label}
                value={control.value}
                onChange={(next) =>
                  onChange({
                    expression: replaceExpressionControl(
                      value.expression,
                      control,
                      next,
                    ),
                  })
                }
              />
            ),
          )}
        </div>
      );
    }
  }

  return (
    <div className="w-52">
      <ValueInput label={`${label} value`} value={value} onChange={onChange} />
    </div>
  );
}

export function CallControls({
  calls,
  onChange,
  boundArguments = [],
}: {
  boundArguments?: number[];
  calls: StrudelCall[];
  onChange: (calls: StrudelCall[]) => void;
}) {
  const items = calls.flatMap((call, callIdx) => {
    if (call.args.length === 0) {
      return [
        <span
          key={callIdx}
          className="rounded border border-border/60 bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground"
        >
          {call.name}()
        </span>,
      ];
    }
    return call.args.flatMap((value, argIdx) => {
      if (calls.length === 1 && boundArguments.includes(argIdx)) return [];
      const label = `${call.name}${call.args.length > 1 ? ` ${argIdx + 1}` : ''}`;
      return [
        <ArgumentControl
          key={`${callIdx}:${argIdx}`}
          name={call.name}
          label={label}
          value={value}
          onChange={(next) =>
            onChange(
              calls.map((item, i) =>
                i === callIdx
                  ? {
                      ...item,
                      enabled: true,
                      args: item.args.map((a, j) => (j === argIdx ? next : a)),
                    }
                  : item,
              ),
            )
          }
        />,
      ];
    });
  });

  if (items.length === 0) return null;

  return (
    <div className="flex max-w-96 flex-wrap items-center justify-center gap-4 px-3 pt-1 pb-3.5 font-mono text-xs">
      {items}
    </div>
  );
}
