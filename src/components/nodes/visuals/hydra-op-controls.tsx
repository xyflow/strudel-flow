import type { CustomControlsProps } from '../define-node';
import { ParameterKnob } from '../shared/parameter-knob';
import {
  defaultParamsForOp,
  HYDRA_OPS_BY_KIND,
  HYDRA_OPS_BY_NAME,
  type HydraOpKind,
} from '@/lib/hydra-catalog';

export type HydraOpData = {
  op?: string;
  params?: Record<string, number>;
  buffer?: string;
  argumentSlots?: number[];
};

const BUFFERS = ['o0', 'o1', 'o2', 'o3'] as const;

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
        <div className="grid grid-cols-4 gap-1">
          {BUFFERS.map((buf) => {
            const selected = (values.buffer ?? 'o0') === buf;
            return (
              <button
                key={buf}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ buffer: buf })}
                className={`h-7 rounded border text-[11px] transition-colors ${
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground'
                }`}
              >
                {buf}
              </button>
            );
          })}
        </div>
      )}

      {spec.params.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3">
          {spec.params.map((param) => {
            const raw = params[param.key];
            const value =
              typeof raw === 'number' && Number.isFinite(raw)
                ? raw
                : param.default;
            return (
              <ParameterKnob
                key={`${activeName}:${param.key}`}
                label={param.label}
                value={value}
                min={Math.min(param.min, value)}
                max={Math.max(param.max, value)}
                step={param.step}
                format={(next) => String(Number(next.toFixed(3)))}
                onChange={(next) =>
                  onChange({
                    params: {
                      ...defaultParamsForOp(activeName),
                      ...params,
                      [param.key]: next,
                    },
                  })
                }
              />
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
