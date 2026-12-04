export type HydraParamSpec = {
  key: string;
  label: string;
  default: number;
  min: number;
  max: number;
  step: number;
};

export type HydraOpKind = 'source' | 'color' | 'geometry' | 'mod';

export type HydraOpSpec = {
  name: string;
  label: string;
  kind: HydraOpKind;
  params: HydraParamSpec[];
  takesTexture?: boolean;
  bufferArg?: boolean;
};

export const HYDRA_SOURCES: HydraOpSpec[] = [
  {
    name: 'osc',
    label: 'osc',
    kind: 'source',
    params: [
      { key: 'freq', label: 'freq', default: 10, min: 0.1, max: 120, step: 0.5 },
      { key: 'sync', label: 'sync', default: 0.1, min: -2, max: 2, step: 0.05 },
      { key: 'offset', label: 'offset', default: 0, min: 0, max: 360, step: 1 },
    ],
  },
  {
    name: 'noise',
    label: 'noise',
    kind: 'source',
    params: [
      { key: 'scale', label: 'scale', default: 10, min: 0.5, max: 60, step: 0.5 },
      { key: 'offset', label: 'offset', default: 0.1, min: 0, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'voronoi',
    label: 'voronoi',
    kind: 'source',
    params: [
      { key: 'scale', label: 'scale', default: 5, min: 0.5, max: 40, step: 0.5 },
      { key: 'speed', label: 'speed', default: 0.3, min: 0, max: 5, step: 0.05 },
      { key: 'blending', label: 'blend', default: 0.3, min: 0, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'shape',
    label: 'shape',
    kind: 'source',
    params: [
      { key: 'sides', label: 'sides', default: 3, min: 2, max: 16, step: 1 },
      { key: 'radius', label: 'radius', default: 0.3, min: 0.01, max: 1, step: 0.01 },
      { key: 'smoothing', label: 'smooth', default: 0.01, min: 0, max: 0.5, step: 0.01 },
    ],
  },
  {
    name: 'gradient',
    label: 'gradient',
    kind: 'source',
    params: [
      { key: 'speed', label: 'speed', default: 0, min: -5, max: 5, step: 0.1 },
    ],
  },
  {
    name: 'solid',
    label: 'solid',
    kind: 'source',
    params: [
      { key: 'r', label: 'r', default: 0, min: 0, max: 1, step: 0.02 },
      { key: 'g', label: 'g', default: 0, min: 0, max: 1, step: 0.02 },
      { key: 'b', label: 'b', default: 0, min: 0, max: 1, step: 0.02 },
      { key: 'a', label: 'a', default: 1, min: 0, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'src',
    label: 'src',
    kind: 'source',
    bufferArg: true,
    params: [],
  },
];

export const HYDRA_COLORS: HydraOpSpec[] = [
  {
    name: 'color',
    label: 'color',
    kind: 'color',
    params: [
      { key: 'r', label: 'r', default: 1, min: 0, max: 2, step: 0.02 },
      { key: 'g', label: 'g', default: 1, min: 0, max: 2, step: 0.02 },
      { key: 'b', label: 'b', default: 1, min: 0, max: 2, step: 0.02 },
    ],
  },
  {
    name: 'colorama',
    label: 'colorama',
    kind: 'color',
    params: [
      { key: 'amount', label: 'amount', default: 0.005, min: 0, max: 1, step: 0.005 },
    ],
  },
  {
    name: 'luma',
    label: 'luma',
    kind: 'color',
    params: [
      { key: 'threshold', label: 'thresh', default: 0.5, min: 0, max: 1, step: 0.02 },
      { key: 'tolerance', label: 'tol', default: 0.1, min: 0, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'invert',
    label: 'invert',
    kind: 'color',
    params: [
      { key: 'amount', label: 'amount', default: 1, min: 0, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'saturate',
    label: 'saturate',
    kind: 'color',
    params: [
      { key: 'amount', label: 'amount', default: 2, min: 0, max: 5, step: 0.05 },
    ],
  },
  {
    name: 'hue',
    label: 'hue',
    kind: 'color',
    params: [
      { key: 'amount', label: 'amount', default: 0.4, min: 0, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'contrast',
    label: 'contrast',
    kind: 'color',
    params: [
      { key: 'amount', label: 'amount', default: 1.6, min: 0, max: 4, step: 0.05 },
    ],
  },
  {
    name: 'brightness',
    label: 'brightness',
    kind: 'color',
    params: [
      { key: 'amount', label: 'amount', default: 0.4, min: -1, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'posterize',
    label: 'posterize',
    kind: 'color',
    params: [
      { key: 'bins', label: 'bins', default: 3, min: 1, max: 16, step: 1 },
      { key: 'gamma', label: 'gamma', default: 0.6, min: 0.1, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'thresh',
    label: 'thresh',
    kind: 'color',
    params: [
      { key: 'threshold', label: 'thresh', default: 0.5, min: 0, max: 1, step: 0.02 },
      { key: 'tolerance', label: 'tol', default: 0.04, min: 0, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'shift',
    label: 'shift',
    kind: 'color',
    params: [
      { key: 'r', label: 'r', default: 0.5, min: -1, max: 1, step: 0.02 },
      { key: 'g', label: 'g', default: 0, min: -1, max: 1, step: 0.02 },
      { key: 'b', label: 'b', default: 0, min: -1, max: 1, step: 0.02 },
      { key: 'a', label: 'a', default: 0, min: -1, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'sum',
    label: 'sum',
    kind: 'color',
    params: [
      { key: 'scale', label: 'scale', default: 1, min: 0, max: 4, step: 0.05 },
    ],
  },
  {
    name: 'r',
    label: 'r',
    kind: 'color',
    params: [
      { key: 'scale', label: 'scale', default: 1, min: 0, max: 4, step: 0.05 },
      { key: 'offset', label: 'offset', default: 0, min: -1, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'g',
    label: 'g',
    kind: 'color',
    params: [
      { key: 'scale', label: 'scale', default: 1, min: 0, max: 4, step: 0.05 },
      { key: 'offset', label: 'offset', default: 0, min: -1, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'b',
    label: 'b',
    kind: 'color',
    params: [
      { key: 'scale', label: 'scale', default: 1, min: 0, max: 4, step: 0.05 },
      { key: 'offset', label: 'offset', default: 0, min: -1, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'a',
    label: 'a',
    kind: 'color',
    params: [
      { key: 'scale', label: 'scale', default: 1, min: 0, max: 4, step: 0.05 },
      { key: 'offset', label: 'offset', default: 0, min: -1, max: 1, step: 0.02 },
    ],
  },
];

export const HYDRA_GEOMETRY: HydraOpSpec[] = [
  {
    name: 'rotate',
    label: 'rotate',
    kind: 'geometry',
    params: [
      { key: 'angle', label: 'angle', default: 0.2, min: -3.14, max: 3.14, step: 0.02 },
      { key: 'speed', label: 'speed', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'scale',
    label: 'scale',
    kind: 'geometry',
    params: [
      { key: 'amount', label: 'amount', default: 1.5, min: 0.1, max: 8, step: 0.05 },
      { key: 'xMult', label: 'x', default: 1, min: 0.1, max: 4, step: 0.05 },
      { key: 'yMult', label: 'y', default: 1, min: 0.1, max: 4, step: 0.05 },
    ],
  },
  {
    name: 'kaleid',
    label: 'kaleid',
    kind: 'geometry',
    params: [
      { key: 'nSides', label: 'sides', default: 4, min: 1, max: 16, step: 1 },
    ],
  },
  {
    name: 'pixelate',
    label: 'pixelate',
    kind: 'geometry',
    params: [
      { key: 'pixelX', label: 'x', default: 20, min: 1, max: 200, step: 1 },
      { key: 'pixelY', label: 'y', default: 20, min: 1, max: 200, step: 1 },
    ],
  },
  {
    name: 'repeat',
    label: 'repeat',
    kind: 'geometry',
    params: [
      { key: 'repeatX', label: 'x', default: 3, min: 1, max: 16, step: 1 },
      { key: 'repeatY', label: 'y', default: 3, min: 1, max: 16, step: 1 },
    ],
  },
  {
    name: 'repeatX',
    label: 'repeatX',
    kind: 'geometry',
    params: [
      { key: 'reps', label: 'reps', default: 3, min: 1, max: 16, step: 1 },
      { key: 'offset', label: 'offset', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'repeatY',
    label: 'repeatY',
    kind: 'geometry',
    params: [
      { key: 'reps', label: 'reps', default: 3, min: 1, max: 16, step: 1 },
      { key: 'offset', label: 'offset', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'scroll',
    label: 'scroll',
    kind: 'geometry',
    params: [
      { key: 'scrollX', label: 'x', default: 0.5, min: -20, max: 20, step: 0.1 },
      { key: 'scrollY', label: 'y', default: 0.5, min: -20, max: 20, step: 0.1 },
      { key: 'speedX', label: 'speedX', default: 0, min: -2, max: 2, step: 0.05 },
      { key: 'speedY', label: 'speedY', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'scrollX',
    label: 'scrollX',
    kind: 'geometry',
    params: [
      { key: 'scrollX', label: 'scroll', default: 0.5, min: -20, max: 20, step: 0.1 },
      { key: 'speed', label: 'speed', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'scrollY',
    label: 'scrollY',
    kind: 'geometry',
    params: [
      { key: 'scrollY', label: 'scroll', default: 0.5, min: -20, max: 20, step: 0.1 },
      { key: 'speed', label: 'speed', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
];

export const HYDRA_MODS: HydraOpSpec[] = [
  {
    name: 'modulate',
    label: 'modulate',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'amount', label: 'amount', default: 0.1, min: 0, max: 2, step: 0.02 },
    ],
  },
  {
    name: 'modulateScale',
    label: 'modScale',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'multiple', label: 'mult', default: 1, min: 0, max: 5, step: 0.05 },
      { key: 'offset', label: 'offset', default: 1, min: 0, max: 5, step: 0.05 },
    ],
  },
  {
    name: 'modulateRotate',
    label: 'modRotate',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'multiple', label: 'mult', default: 1, min: 0, max: 6, step: 0.05 },
      { key: 'offset', label: 'offset', default: 0, min: -3.14, max: 3.14, step: 0.05 },
    ],
  },
  {
    name: 'modulateKaleid',
    label: 'modKaleid',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'nSides', label: 'sides', default: 4, min: 1, max: 16, step: 1 },
    ],
  },
  {
    name: 'modulatePixelate',
    label: 'modPixel',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'multiple', label: 'mult', default: 10, min: 1, max: 60, step: 1 },
      { key: 'offset', label: 'offset', default: 3, min: 0, max: 20, step: 1 },
    ],
  },
  {
    name: 'modulateHue',
    label: 'modHue',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'amount', label: 'amount', default: 1, min: 0, max: 5, step: 0.05 },
    ],
  },
  {
    name: 'modulateRepeat',
    label: 'modRepeat',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'repeatX', label: 'x', default: 3, min: 1, max: 16, step: 1 },
      { key: 'repeatY', label: 'y', default: 3, min: 1, max: 16, step: 1 },
      { key: 'offsetX', label: 'offX', default: 0.5, min: -2, max: 2, step: 0.05 },
      { key: 'offsetY', label: 'offY', default: 0.5, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'modulateRepeatX',
    label: 'modRepX',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'reps', label: 'reps', default: 3, min: 1, max: 16, step: 1 },
      { key: 'offset', label: 'offset', default: 0.5, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'modulateRepeatY',
    label: 'modRepY',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'reps', label: 'reps', default: 3, min: 1, max: 16, step: 1 },
      { key: 'offset', label: 'offset', default: 0.5, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'modulateScrollX',
    label: 'modScrollX',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'scrollX', label: 'scroll', default: 0.5, min: -10, max: 10, step: 0.1 },
      { key: 'speed', label: 'speed', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'modulateScrollY',
    label: 'modScrollY',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'scrollY', label: 'scroll', default: 0.5, min: -10, max: 10, step: 0.1 },
      { key: 'speed', label: 'speed', default: 0, min: -2, max: 2, step: 0.05 },
    ],
  },
  {
    name: 'diff',
    label: 'diff',
    kind: 'mod',
    takesTexture: true,
    params: [],
  },
  {
    name: 'blend',
    label: 'blend',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'amount', label: 'amount', default: 0.5, min: 0, max: 1, step: 0.02 },
    ],
  },
  {
    name: 'add',
    label: 'add',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'amount', label: 'amount', default: 1, min: 0, max: 2, step: 0.02 },
    ],
  },
  {
    name: 'sub',
    label: 'sub',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'amount', label: 'amount', default: 1, min: 0, max: 2, step: 0.02 },
    ],
  },
  {
    name: 'mult',
    label: 'mult',
    kind: 'mod',
    takesTexture: true,
    params: [
      { key: 'amount', label: 'amount', default: 1, min: 0, max: 2, step: 0.02 },
    ],
  },
  {
    name: 'layer',
    label: 'layer',
    kind: 'mod',
    takesTexture: true,
    params: [],
  },
  {
    name: 'mask',
    label: 'mask',
    kind: 'mod',
    takesTexture: true,
    params: [],
  },
];

export const HYDRA_OPS_BY_KIND: Record<HydraOpKind, HydraOpSpec[]> = {
  source: HYDRA_SOURCES,
  color: HYDRA_COLORS,
  geometry: HYDRA_GEOMETRY,
  mod: HYDRA_MODS,
};

export const HYDRA_OPS_BY_NAME: Record<string, HydraOpSpec> = Object.fromEntries(
  [...HYDRA_SOURCES, ...HYDRA_COLORS, ...HYDRA_GEOMETRY, ...HYDRA_MODS].map(
    (spec) => [spec.name, spec],
  ),
);

export const HYDRA_NODE_TYPES = new Set([
  'hydra-source-node',
  'hydra-color-node',
  'hydra-geometry-node',
  'hydra-mod-node',
  'hydra-node',
]);

export function hydraNodeTypeForKind(kind: HydraOpKind): string {
  return `hydra-${kind}-node`;
}

export type HydraPatternParam = { pattern: string };
export type HydraParamValue = number | HydraPatternParam;

export function isHydraPatternParam(
  value: unknown,
): value is HydraPatternParam {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as HydraPatternParam).pattern === 'string'
  );
}

export function defaultParamsForOp(
  opName: string,
): Record<string, HydraParamValue> {
  const spec = HYDRA_OPS_BY_NAME[opName];
  if (!spec) return {};
  return Object.fromEntries(spec.params.map((p) => [p.key, p.default]));
}

export function formatHydraCall(
  opName: string,
  params: Record<string, HydraParamValue>,
  options: { buffer?: string; textureInput?: string } = {},
): string {
  const spec = HYDRA_OPS_BY_NAME[opName];
  if (!spec) return `${opName}()`;
  if (spec.bufferArg) {
    return `${opName}(${options.buffer || 's0'})`;
  }
  const formattedArgs = spec.params.map((p) => {
    const val = params[p.key];
    if (isHydraPatternParam(val)) {
      return `H(${JSON.stringify(val.pattern)})`;
    }
    return String(
      typeof val === 'number' && Number.isFinite(val) ? val : p.default,
    );
  });
  if (spec.takesTexture) {
    const tex = options.textureInput || 'osc(10, 0.1, 0.8)';
    return `${opName}(${[tex, ...formattedArgs].join(', ')})`;
  }
  return `${opName}(${formattedArgs.join(', ')})`;
}
