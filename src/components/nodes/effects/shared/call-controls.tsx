import { ParameterKnob } from '../../shared/parameter-knob';
import { callKnobRange } from './call-knob';
import {
  isExpressionValue,
  type CallValue,
  type StrudelCall,
} from '@/lib/strudel/calls';

export function CallControls({
  calls,
  onChange,
}: {
  calls: StrudelCall[];
  boundArguments?: number[];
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

  const singleNumeric = calls.every(
    (call) =>
      call.args.length === 1 &&
      typeof call.args[0] === 'number' &&
      Number.isFinite(call.args[0]),
  );

  if (singleNumeric) {
    return (
      <div className="flex flex-wrap justify-center gap-4 px-4 pt-1 pb-5">
        {calls.map((call, callIndex) => {
          const value = call.args[0] as number;
          const range = callKnobRange(call.name, value);
          return (
            <ParameterKnob
              key={`${call.name}-${callIndex}`}
              label={call.name}
              value={value}
              min={range.min}
              max={range.max}
              step={range.step}
              format={(n) => String(Number(n.toFixed(3)))}
              onChange={(n) => updateArg(callIndex, 0, n)}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div className="nodrag flex w-60 flex-col gap-2.5 px-3 pt-0.5 pb-3.5">
      {calls.map((call, callIndex) =>
        call.args.map((arg, argIndex) => {
          const key = `${call.name}-${callIndex}-${argIndex}`;
          if (typeof arg === 'number' && Number.isFinite(arg)) {
            const range = callKnobRange(call.name, arg);
            return (
              <div key={key} className="flex justify-center">
                <ParameterKnob
                  label={call.name}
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
