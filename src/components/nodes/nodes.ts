import { createElement, type ComponentType } from 'react';
import type { XYPosition } from '@xyflow/react';
import { nanoid } from 'nanoid';
import { useAppStore } from '@/store/app-store';
import {
  callsFromValues,
  serializeCalls,
  sourceCalls,
  type SimpleNode,
  type StrudelCall,
} from '@/lib/strudel/calls';
import { defaultParamsForOp } from '@/lib/hydra/catalog';
import WorkflowNode from './shared/workflow-node';
import { StackGroupNode } from './shared/stack-group-node';
import { CodeControls } from './shared/code-controls';
import { CallControls } from './effects/shared/call-controls';
import { PadNode } from './instruments/pad/pad-node';
import { generatePattern as generatePad, type PadData } from './instruments/pad/pad';
import { ChordNode } from './instruments/chord/chord-node';
import { generatePattern as generateChord, type ChordData } from './instruments/chord/chord';
import { SynthSelectNode } from './sounds/synth-select/synth-select-node';
import { generatePattern as generateSound, type VoiceData } from './sounds/synth-select/synth-select';
import { SamplesControls } from './sounds/samples/samples-controls';
import { ScaleNode } from './effects/scale/scale-node';
import { generatePattern as generateScale, type ScaleData } from './effects/scale/scale';
import { ScopeNode } from './effects/scope/scope-node';
import { generatePattern as generateScope, type ScopeData } from './effects/scope/scope';
import { TimeNode } from './effects/time/time-node';
import { generatePattern as generateTime, type TimeData } from './effects/time/time';
import {
  HydraColorControls,
  HydraGeometryControls,
  HydraModControls,
  HydraSourceControls,
  type HydraOpData,
} from './visuals/hydra-op-controls';
import { HydraOutControls, type HydraOutData } from './visuals/hydra-out-controls';
import {
  DEFAULT_HYDRA_CODE,
  HydraNodeControls,
  type HydraData,
} from './visuals/hydra-node';
import type {
  AppNode,
  AppNodeType,
  CustomControlsProps,
  NodeCategory,
  NodeDefinition,
  WorkflowNodeData,
  WorkflowNodeProps,
} from './types';

export type {
  AppNode,
  AppNodeType,
  CustomControlsProps,
  NodeCategory,
  NodeDefinition,
  WorkflowNodeData,
  WorkflowNodeProps,
} from './types';

function customNode<T extends Record<string, unknown>>(config: {
  id: string;
  title: string;
  category: NodeCategory;
  icon: NodeDefinition['icon'];
  order?: number;
  menuHidden?: boolean;
  defaults?: T;
  component: ComponentType<CustomControlsProps<T>>;
  generate: (values: T, input: string, scopeId?: string) => string;
}): NodeDefinition {
  const defaults = (config.defaults ?? {}) as T;
  return {
    id: config.id,
    title: config.title,
    category: config.category,
    icon: config.icon,
    order: config.order,
    menuHidden: config.menuHidden,
    defaults,
    generatePattern: (data, input, scopeId) =>
      config.generate({ ...defaults, ...data } as T, input, scopeId),
    renderControls: (data, update, context) =>
      createElement(config.component, {
        ...context,
        values: { ...defaults, ...data } as T,
        onChange: update,
      }),
  };
}

function callNode(
  id: string,
  values: SimpleNode,
  options: { category?: NodeCategory; menuHidden?: boolean; order?: number } = {},
): NodeDefinition {
  const defaults = callsFromValues(values);
  if (!defaults.length) throw new Error(`Node ${id} needs at least one value.`);
  serializeCalls(defaults);
  const title = defaults[0].name;
  const getCalls = (data: Record<string, unknown>) =>
    (data.calls ?? defaults) as StrudelCall[];
  return {
    id,
    title,
    category:
      options.category ??
      (sourceCalls.has(title) ? 'Instruments' : 'Audio Effects'),
    icon: sourceCalls.has(title) ? 'Music' : 'Waves',
    order: options.order,
    menuHidden: options.menuHidden,
    defaults: { calls: defaults },
    generatePattern: (data, input) => serializeCalls(getCalls(data), input),
    renderControls: (data, update) =>
      createElement(CallControls, {
        calls: getCalls(data),
        boundArguments: data.argumentSlots as number[] | undefined,
        onChange: (calls) => update({ calls }),
      }),
  };
}

const ALL_NODES: NodeDefinition[] = [
  // Instruments
  customNode<PadData>({
    id: 'pad-node',
    title: 'Pad',
    category: 'Instruments',
    icon: 'Grid3x3',
    order: 4,
    component: PadNode,
    generate: generatePad,
  }),
  customNode<ChordData>({
    id: 'chord-node',
    title: 'Chords',
    category: 'Instruments',
    icon: 'Music2',
    order: 5,
    component: ChordNode,
    generate: generateChord,
  }),

  // Sounds
  customNode<VoiceData>({
    id: 'synth-select-node',
    title: 'Sound',
    category: 'Synths',
    icon: 'CheckCheck',
    order: 9,
    component: SynthSelectNode,
    generate: generateSound,
  }),
  customNode<{ source?: string; sampleMap?: Record<string, string | string[]> }>({
    id: 'samples-node',
    title: 'Samples',
    category: 'Synths',
    icon: 'Music',
    order: 10,
    component: SamplesControls,
    generate: (_values, input) => input,
  }),

  // Audio Effects
  customNode<ScopeData>({
    id: 'scope-node',
    title: 'Scope',
    category: 'Audio Effects',
    icon: 'Activity',
    order: 0,
    component: ScopeNode,
    generate: generateScope,
  }),
  customNode<TimeData>({
    id: 'time-node',
    title: 'Time',
    category: 'Audio Effects',
    icon: 'Clock',
    order: 1,
    component: TimeNode,
    generate: generateTime,
  }),
  customNode<ScaleData>({
    id: 'scale-node',
    title: 'Scale',
    category: 'Audio Effects',
    icon: 'Music',
    order: 2,
    component: ScaleNode,
    generate: generateScale,
  }),
  callNode('adsr-node', { attack: 0.1, decay: 0.1, sustain: 0.7, release: 0.2 }),
  callNode('level-node', { gain: 1, pan: 0.5, postgain: 1 }),
  callNode('lpf-node', { lpf: 1000, lpq: 1 }),
  callNode('phaser-node', { phaser: 1, phaserdepth: 0.5 }),
  callNode('room-node', { room: 0, rsize: 1, rfade: 0.5, rlp: 10000, rdim: 8000 }),
  callNode('texture-node', { distort: 0, crush: 16, fm: 0 }),

  // Visuals (Hydra)
  customNode<HydraOpData>({
    id: 'hydra-source-node',
    title: 'Source',
    category: 'Visuals',
    icon: 'Sparkles',
    order: 1,
    defaults: { op: 'osc', params: defaultParamsForOp('osc'), buffer: 'o0' },
    component: HydraSourceControls,
    generate: (_values, input) => input,
  }),
  customNode<HydraOpData>({
    id: 'hydra-color-node',
    title: 'Color',
    category: 'Visuals',
    icon: 'Palette',
    order: 2,
    defaults: { op: 'color', params: defaultParamsForOp('color') },
    component: HydraColorControls,
    generate: (_values, input) => input,
  }),
  customNode<HydraOpData>({
    id: 'hydra-geometry-node',
    title: 'Geometry',
    category: 'Visuals',
    icon: 'Shapes',
    order: 3,
    defaults: { op: 'kaleid', params: defaultParamsForOp('kaleid') },
    component: HydraGeometryControls,
    generate: (_values, input) => input,
  }),
  customNode<HydraOpData>({
    id: 'hydra-mod-node',
    title: 'Blend / Mod',
    category: 'Visuals',
    icon: 'Blend',
    order: 4,
    defaults: {
      op: 'modulate',
      params: defaultParamsForOp('modulate'),
      argumentSlots: [0],
    },
    component: HydraModControls,
    generate: (_values, input) => input,
  }),
  customNode<HydraOutData>({
    id: 'hydra-out-node',
    title: 'Output',
    category: 'Visuals',
    icon: 'Monitor',
    order: 5,
    defaults: { buffer: 'o0', opacity: 0.45 },
    component: HydraOutControls,
    generate: (_values, input) => input,
  }),
  customNode<HydraData>({
    id: 'hydra-node',
    title: 'Hydra Code',
    category: 'Visuals',
    icon: 'Code',
    order: 6,
    menuHidden: true,
    defaults: { code: DEFAULT_HYDRA_CODE, opacity: 0.45 },
    component: HydraNodeControls,
    generate: (_values, input) => input,
  }),

  // Hidden paste/system nodes
  callNode('pattern-call-node', { s: 'bd sd' }, { category: 'Instruments', menuHidden: true }),
  callNode('effect-call-node', { gain: 1 }, { category: 'Audio Effects', menuHidden: true }),
  customNode<{ expression?: string }>({
    id: 'expression-node',
    title: 'Code',
    category: 'Instruments',
    icon: 'Code',
    menuHidden: true,
    defaults: { expression: '' },
    component: CodeControls,
    generate: ({ expression }, input) => {
      const code = (expression ?? '').trim();
      if (!code) return input;
      if (input) return code.startsWith('.') ? `${input}${code}` : `${input}.${code}`;
      return `(${code})`;
    },
  }),
  {
    id: 'stack-group-node',
    title: 'Stack',
    category: 'Instruments',
    icon: 'Layers',
    menuHidden: true,
    order: 50,
    defaults: {},
    generatePattern: (_data, input) => input,
  },
];

export const nodeDefinitions: Record<string, NodeDefinition> = Object.fromEntries(
  [...ALL_NODES]
    .sort(
      (a, b) =>
        (a.order ?? 100) - (b.order ?? 100) || a.title.localeCompare(b.title),
    )
    .map((definition) => [definition.id, definition]),
);

function createNodeComponent(definition: NodeDefinition) {
  return function RegisteredNode({ id, data }: WorkflowNodeProps) {
    const update = useAppStore((state) => state.updateNodeData);
    const isPlaying = useAppStore((state) => state.isPlaying);
    const nodeData =
      definition.id === 'synth-select-node' ? { ...data, title: 'Sound' } : data;
    return createElement(
      WorkflowNode,
      { id, data: nodeData, type: definition.id },
      definition.renderControls?.(data, (updates) => update(id, updates), {
        id,
        isPlaying,
        isMuted: data.state === 'paused',
      }),
    );
  };
}

export const nodeTypes = Object.fromEntries(
  Object.values(nodeDefinitions).map((definition) => [
    definition.id,
    definition.id === 'stack-group-node'
      ? StackGroupNode
      : createNodeComponent(definition),
  ]),
);

export function createNodeByType({
  type,
  id = nanoid(),
  position = { x: 0, y: 0 },
  data,
}: {
  type: AppNodeType;
  id?: string;
  position?: XYPosition;
  data?: WorkflowNodeData;
}): AppNode {
  if (!Object.prototype.hasOwnProperty.call(nodeDefinitions, type)) {
    throw new Error(`Unknown node type: ${type}`);
  }
  const { title, icon, defaults } = nodeDefinitions[type];
  return {
    id,
    type,
    position,
    ...(type === 'stack-group-node'
      ? { style: { width: 440, height: 280 } }
      : {}),
    data: data ?? {
      ...defaults,
      title,
      icon,
      state: 'running',
    },
  };
}
