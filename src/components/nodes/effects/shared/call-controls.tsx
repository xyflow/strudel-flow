import { ParameterKnob } from '../../shared/parameter-knob';
import { callKnobRange } from './call-knob';
import {
  isExpressionValue,
  type CallValue,
  type StrudelCall,
} from '@/lib/strudel/calls';

const MULTI_ARG_LABELS: Record<string, string[]> = {
  euclid: ['pulses', 'steps'],
  euclidRot: ['pulses', 'steps', 'rot'],
  rib: ['offset', 'cycles'],
  ribbon: ['offset', 'cycles'],
  diode: ['drive', 'gain'],
  asym: ['drive', 'gain'],
  soft: ['drive', 'gain'],
  hard: ['drive', 'gain'],
  cubic: ['drive', 'gain'],
  fold: ['drive', 'gain'],
  sinefold: ['drive', 'gain'],
  chebyshev: ['drive', 'gain'],
  dist: ['drive', 'gain'],
  distort: ['drive', 'gain'],
};

function argLabel(call: StrudelCall, argIndex: number): string {
  if (call.args.length === 1) return call.name;
  const labels = MULTI_ARG_LABELS[call.name];
  if (labels?.[argIndex]) return labels[argIndex];
  return `${call.name} ${argIndex + 1}`;
}

export function CallControls({
  calls,
  onChange,
}: {
  calls: StrudelCall[];
  onChange: (calls: StrudelCall[]) => void;
}) {
  const updateArg = (callIndex: number, argIndex: number, next: CallValue) => {
    onChange(
      calls.map((call, idx) =>
        idx === callIndex
          ? {
              ...call,
              args: call.args.map((arg, i) => (i === argIndex ? next : arg)),
            }
          : call,
      ),
    );
  };

  const allNumeric = calls.every(
    (call) =>
      call.args.length >= 1 &&
      call.args.every(
        (arg) => typeof arg === 'number' && Number.isFinite(arg),
      ),
  );

  if (allNumeric) {
    return (
      <div className="flex flex-wrap justify-center gap-4 px-4 pt-1 pb-5">
        {calls.flatMap((call, callIndex) =>
          call.args.map((arg, argIndex) => {
            const value = arg as number;
            const label = argLabel(call, argIndex);
            const range = callKnobRange(label, value);
            return (
              <ParameterKnob
                key={`${call.name}-${callIndex}-${argIndex}`}
                label={label}
                value={value}
                min={range.min}
                max={range.max}
                step={range.step}
                format={(n) => String(Number(n.toFixed(3)))}
                onChange={(n) => updateArg(callIndex, argIndex, n)}
              />
            );
          }),
        )}
      </div>
    );
  }

  return (
    <div className="nodrag flex w-60 flex-col gap-2.5 px-3 pt-0.5 pb-3.5">
      {calls.map((call, callIndex) =>
        call.args.map((arg, argIndex) => {
          const key = `${call.name}-${callIndex}-${argIndex}`;
          if (typeof arg === 'number' && Number.isFinite(arg)) {
            const label = argLabel(call, argIndex);
            const range = callKnobRange(label, arg);
            return (
              <div key={key} className="flex justify-center">
                <ParameterKnob
                  label={label}
                  value={arg}
                  min={range.min}
                  max={range.max}
                  step={range.step}
                  format={(n) => String(Number(n.toFixed(3)))}
                  onChange={(n) => updateArg(callIndex, argIndex, n)}
                />
              </div>
            );
          }

          if (typeof arg === 'boolean') {
            return (
              <button
                key={key}
                type="button"
                aria-pressed={arg}
                onClick={() => updateArg(callIndex, argIndex, !arg)}
                className={`h-8 rounded-md border px-3 font-mono text-xs transition-colors ${
                  arg
                    ? 'border-primary/50 bg-primary/15 text-primary'
                    : 'border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground'
                }`}
              >
                {call.name}: {arg ? 'on' : 'off'}
              </button>
            );
          }

          const text = isExpressionValue(arg)
            ? arg.expression
            : typeof arg === 'string'
              ? arg
              : JSON.stringify(arg);

          return (
            <input
              key={key}
              type="text"
              aria-label={call.name}
              value={text}
              onChange={(event) =>
                updateArg(
                  callIndex,
                  argIndex,
                  isExpressionValue(arg)
                    ? { expression: event.target.value }
                    : event.target.value,
                )
              }
              className="nodrag nopan h-8 w-full rounded-md border border-border/70 bg-muted/35 px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary/50"
            />
          );
        }),
      )}
    </div>
  );
}
