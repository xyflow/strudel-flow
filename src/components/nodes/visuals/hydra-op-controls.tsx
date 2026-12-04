import type { CustomControlsProps } from '../types';
import { ParameterKnob } from '../shared/parameter-knob';
import {
  defaultParamsForOp,
  HYDRA_OPS_BY_KIND,
  HYDRA_OPS_BY_NAME,
  isHydraPatternParam,
  type HydraOpKind,
  type HydraParamValue,
} from '@/lib/hydra/catalog';
import { cn } from '@/lib/utils';

export type HydraOpData = {
  op?: string;
  params?: Record<string, HydraParamValue>;
  buffer?: string;
  argumentSlots?: number[];
};

const SOURCE_BUFFERS = [
  { value: 's0', label: 'Audio (s0)' },
  { value: 'o0', label: 'Feedback (o0)' },
  { value: 'o1', label: 'o1' },
  { value: 'o2', label: 'o2' },
] as const;

export function HydraOpControls({
  kind,
  values,
  onChange,
}: {
  kind: HydraOpKind;
  values: HydraOpData;
  onChange: (updates: Partial<HydraOpData>) => void;
}) {
  const options = HYDRA_OPS_BY_KIND[kind];
  const activeName =
    values.op && HYDRA_OPS_BY_NAME[values.op] ? values.op : options[0].name;
  const spec = HYDRA_OPS_BY_NAME[activeName] ?? options[0];
  const params = values.params ?? {};

  const handleOpChange = (nextOp: string) => {
    onChange({
      op: nextOp,
      params: defaultParamsForOp(nextOp),
    });
  };

  const updateParam = (key: string, nextValue: HydraParamValue) => {
    onChange({
      params: {
        ...defaultParamsForOp(activeName),
        ...params,
        [key]: nextValue,
      },
    });
  };

  return (
    <div className="nodrag flex min-w-52 flex-col gap-3 px-3 pt-0.5 pb-3.5 font-mono text-xs">
      <select
        aria-label={`Hydra ${kind}`}
        value={activeName}
        onChange={(event) => handleOpChange(event.target.value)}
        className="nodrag nopan h-8 w-full rounded-md border border-border/70 bg-muted/40 px-2 text-xs text-foreground outline-none"
      >
        {options.map((item) => (
          <option key={item.name} value={item.name}>
            {item.label}
          </option>
        ))}
      </select>

      {spec.bufferArg && (
        <div className="grid grid-cols-2 gap-1">
          {SOURCE_BUFFERS.map((buf) => {
            const selected = (values.buffer ?? 's0') === buf.value;
            return (
              <button
                key={buf.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ buffer: buf.value })}
                className={cn(
                  'h-7 rounded border px-2 text-[11px] transition-colors',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground',
                )}
              >
                {buf.label}
              </button>
            );
          })}
        </div>
      )}

      {spec.params.length > 0 && (
        <div className="flex flex-wrap items-start justify-center gap-3">
          {spec.params.map((param) => {
            const raw = params[param.key];
            const isPattern = isHydraPatternParam(raw);
            const numericValue =
              typeof raw === 'number' && Number.isFinite(raw)
                ? raw
                : param.default;

            return (
              <div
                key={`${activeName}:${param.key}`}
                className="flex flex-col items-center gap-1"
              >
                {isPattern ? (
                  <div className="flex w-36 flex-col gap-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] text-muted-foreground">
                        {param.label}
                      </span>
                      <button
                        type="button"
                        title="Switch to knob"
                        onClick={() => updateParam(param.key, param.default)}
                        className="rounded border border-primary/50 bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold text-primary"
                      >
                        H
                      </button>
                    </div>
                    <input
                      type="text"
                      aria-label={`${param.label} H pattern`}
                      value={raw.pattern}
                      placeholder="<4 5 6>"
                      onChange={(event) =>
                        updateParam(param.key, { pattern: event.target.value })
                      }
                      className="nodrag nopan h-7 w-full rounded border border-primary/40 bg-background/70 px-2 font-mono text-[11px] text-foreground outline-none focus:border-primary"
                    />
                  </div>
                ) : (
                  <div className="relative flex flex-col items-center">
                    <button
                      type="button"
                      title={`Use H() pattern for ${param.label}`}
                      onClick={() =>
                        updateParam(param.key, { pattern: String(numericValue) })
                      }
                      className="absolute -top-1 -right-1 z-10 rounded border border-border/60 bg-background/80 px-1 text-[9px] font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
                    >
                      H
                    </button>
                    <ParameterKnob
                      label={param.label}
                      value={numericValue}
                      min={Math.min(param.min, numericValue)}
                      max={Math.max(param.max, numericValue)}
                      step={param.step}
                      format={(next) => String(Number(next.toFixed(3)))}
                      onChange={(next) => updateParam(param.key, next)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function HydraSourceControls(props: CustomControlsProps<HydraOpData>) {
  return <HydraOpControls kind="source" values={props.values} onChange={props.onChange} />;
}

export function HydraColorControls(props: CustomControlsProps<HydraOpData>) {
  return <HydraOpControls kind="color" values={props.values} onChange={props.onChange} />;
}

export function HydraGeometryControls(props: CustomControlsProps<HydraOpData>) {
  return <HydraOpControls kind="geometry" values={props.values} onChange={props.onChange} />;
}

export function HydraModControls(props: CustomControlsProps<HydraOpData>) {
  return <HydraOpControls kind="mod" values={props.values} onChange={props.onChange} />;
}
