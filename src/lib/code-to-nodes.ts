import {
  parseChordProgressionSections,
} from '@/components/nodes/instruments/chord/chord';
import { hydraCodeToNodes } from './hydra-to-nodes';
import {
  serializeCalls,
  signals,
  isExpressionValue,
  type StrudelCall,
} from './strudel-calls';
import { expressionControls, numericPatternControls } from './expression-controls';
import { sortNodesParentsFirst } from './graph-utils';
import { nanoid } from 'nanoid';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import {
  parsePatternProgram,
  type ParsedProgramMetadata,
  type PatternPart,
} from './parse-pattern-program';

type BuiltSubtree = {
  nodes: AppNode[];
  edges: Edge[];
  sinkId: string;
  width: number;
  height: number;
};

const H_GAP = 48;
const V_GAP = 24;
const GROUP_PAD_X = 24;
const GROUP_PAD_TOP = 52;
const GROUP_PAD_BOTTOM = 24;

const NATIVE_SCALAR_EFFECTS = new Set([
  'gain',
  'room',
  'lpf',
  'lpq',
  'hpf',
  'hpq',
  'lpa',
  'lpenv',
  'phaser',
  'delay',
  'reverb',
  'vib',
  'shape',
  'crush',
  'distort',
  'pan',
  'speed',
  'fm',
  'fmh',
  'clip',
  'attack',
  'decay',
  'sustain',
  'release',
  'slow',
  'fast',
  'offset',
  'segment',
  'size',
]);

function isNativeEffectCall(part: PatternPart): boolean {
  if (!part.call || part.inputs.length !== 1) return false;
  if (part.arguments && Object.keys(part.arguments).length > 0) return false;
  const { name, args } = part.call;

  if (name === 'bank') {
    return (
      args.length === 1 &&
      typeof args[0] === 'string' &&
      /^[\w-]+$/.test(args[0])
    );
  }
  if (name === 'anchor') {
    return (
      args.length === 1 &&
      typeof args[0] === 'string' &&
      /^[a-gA-G][#b]?-?\d$/.test(args[0])
    );
  }
  if (name === 'mask') {
    if (args.length !== 1 || typeof args[0] !== 'string') return false;
    const controls = numericPatternControls(args[0], 'mask');
    return (
      controls.length > 0 &&
      controls.every(
        (c) =>
          c.kind === 'number' &&
          (c.name === 'patternTiming' || c.value === 0 || c.value === 1),
      )
    );
  }
  if (!NATIVE_SCALAR_EFFECTS.has(name) || args.length !== 1) return false;
  const arg = args[0];
  if (typeof arg === 'number') return true;
  if (isExpressionValue(arg)) {
    return expressionControls(arg.expression, name).length > 0;
  }
  if (typeof arg === 'string') {
    return numericPatternControls(arg, name).length > 0;
  }
  return false;
}

function isSimpleMergeableEffect(part: PatternPart): boolean {
  if (!isNativeEffectCall(part) || !part.call) return false;
  if (['bank', 'mask', 'anchor'].includes(part.call.name)) return false;
  return typeof part.call.args[0] === 'number';
}

function isSoundCall(part: PatternPart): string | undefined {
  const call = part.call;
  if (
    call &&
    ['s', 'sound'].includes(call.name) &&
    call.args.length === 1 &&
    typeof call.args[0] === 'string' &&
    (!part.arguments || Object.keys(part.arguments).length === 0)
  ) {
    return call.args[0];
  }
  return undefined;
}

function isChordSectionsCall(part: PatternPart) {
  const call = part.call;
  if (
    part.inputs.length === 0 &&
    call &&
    call.name === 'note' &&
    call.args.length === 1 &&
    typeof call.args[0] === 'string'
  ) {
    return parseChordProgressionSections(call.args[0]);
  }
  return null;
}

function isCodeFallbackPart(part: PatternPart): boolean {
  if (part.call?.name === 'stack' && part.inputs.length > 0) return false;
  if (part.expression !== undefined) {
    return !signals.includes(part.expression);
  }
  if (isSoundCall(part) !== undefined) return false;
  if (isChordSectionsCall(part) !== null) return false;
  if (isNativeEffectCall(part)) return false;
  return true;
}

function partToCodeFragment(part: PatternPart): string {
  if (part.expression !== undefined) return part.expression;
  if (part.call) return serializeCalls([part.call]);
  return '';
}

function estimateNodeSize(
  type: string,
  data: Record<string, unknown>,
): { width: number; height: number } {
  if (type === 'chord-node') {
    const bars = Array.isArray(data.chordBars) ? data.chordBars.length : 4;
    const rows = Math.ceil(Math.min(16, bars + 1) / 4);
    return { width: 296, height: Math.max(210, rows * 56 + 140) };
  }
  if (type === 'synth-select-node') return { width: 248, height: 146 };
  if (type === 'samples-node') return { width: 280, height: 112 };
  if (type === 'hydra-node') return { width: 320, height: 240 };
  if (type === 'expression-node') {
    const text = String(data.expression ?? '');
    const lines = Math.min(6, Math.max(2, Math.ceil(text.length / 32), text.split('\n').length));
    return { width: 280, height: Math.max(122, lines * 22 + 80) };
  }

  const calls = Array.isArray(data.calls) ? (data.calls as StrudelCall[]) : [];
  if (calls.length === 1 && calls[0].name === 'mask') {
    return { width: 264, height: 148 };
  }
  if (calls.length === 1 && calls[0].name === 'bank') {
    return { width: 236, height: 122 };
  }
  const totalArgs = calls.reduce(
    (sum, call) => sum + Math.max(1, call.args.length),
    0,
  );
  const cols = Math.min(3, Math.max(1, totalArgs));
  const rows = Math.ceil(totalArgs / 3);
  return {
    width: Math.max(236, cols * 102 + 48),
    height: Math.max(168, rows * 136 + 64),
  };
}

function shiftRootNodes(nodes: AppNode[], dx: number, dy: number): AppNode[] {
  return nodes.map((item) =>
    item.parentId
      ? item
      : {
          ...item,
          position: { x: item.position.x + dx, y: item.position.y + dy },
        },
  );
}

export function codeToNodes(
  node: AppNode,
  code: string,
  nodes: AppNode[],
  edges: Edge[],
  beatsPerCycle = 4,
): {
  cpm?: string;
  metadata?: ParsedProgramMetadata;
  nodes: AppNode[];
  edges: Edge[];
} {
  if (edges.some((edge) => edge.target === node.id))
    throw new Error('Cannot replace a node with an input.');
  const { pattern, setup, samples, cps, hydra, metadata } =
    parsePatternProgram(code);

  const others = nodes.filter((item) => item.id !== node.id);
  const originX = node.position.x;
  const originY = others.length
    ? Math.max(
        node.position.y,
        ...others.map(
          (item) => item.position.y + (item.measured?.height ?? 200) + 48,
        ),
      )
    : node.position.y;
  const state = node.data.state ?? 'running';
  let usedInitialId = false;
  const nextId = () => {
    if (!usedInitialId) {
      usedInitialId = true;
      return node.id;
    }
    return nanoid();
  };

  function makeEdge(
    source: string,
    target: string,
    targetHandle?: string,
  ): Edge {
    return {
      id: nanoid(),
      source,
      target,
      type: 'default',
      ...(targetHandle ? { targetHandle } : {}),
    };
  }

  function buildSubtree(
    part: PatternPart,
    argumentBranch = false,
  ): BuiltSubtree {
    // 1. Stack group -> real React Flow Sub-Flow parent node
    if (part.call?.name === 'stack' && part.inputs.length > 0) {
      if (part.inputs.length === 1) {
        return buildSubtree(part.inputs[0], argumentBranch);
      }
      const groupId = nextId();
      const children = part.inputs.map((input) =>
        buildSubtree(input, argumentBranch),
      );
      let cursorY = GROUP_PAD_TOP;
      let maxChildWidth = 0;
      const childNodes: AppNode[] = [];
      const childEdges: Edge[] = [];

      for (const child of children) {
        maxChildWidth = Math.max(maxChildWidth, child.width);
        for (const item of child.nodes) {
          if (!item.parentId) {
            childNodes.push({
              ...item,
              parentId: groupId,
              position: {
                x: item.position.x + GROUP_PAD_X,
                y: item.position.y + cursorY,
              },
            });
          } else {
            childNodes.push(item);
          }
        }
        childEdges.push(...child.edges);
        cursorY += child.height + V_GAP;
      }

      const width = Math.max(320, maxChildWidth + GROUP_PAD_X * 2);
      const height = Math.max(200, cursorY - V_GAP + GROUP_PAD_BOTTOM);
      const groupNode: AppNode = {
        id: groupId,
        type: 'stack-group-node',
        position: { x: 0, y: 0 },
        style: { width, height },
        data: {
          title: part.label || 'Stack',
          icon: 'Layers',
          state,
        },
      };

      return {
        nodes: [groupNode, ...childNodes],
        edges: childEdges,
        sinkId: groupId,
        width,
        height,
      };
    }

    // 2. Pitched chord progression -> series of chained Chord nodes
    const chordSections = isChordSectionsCall(part);
    if (chordSections) {
      const builtNodes: AppNode[] = [];
      const builtEdges: Edge[] = [];
      let cursorX = 0;
      let maxHeight = 0;
      let prevId: string | null = null;

      chordSections.forEach((bars, index) => {
        const id = nextId();
        const title =
          chordSections.length > 1 ? `Chords ${index + 1}` : 'Chords';
        const data = {
          title,
          chordBars: bars,
          state,
        };
        const size = estimateNodeSize('chord-node', data);
        builtNodes.push({
          id,
          type: 'chord-node',
          position: { x: cursorX, y: 0 },
          data,
        });
        if (prevId) builtEdges.push(makeEdge(prevId, id));
        prevId = id;
        cursorX += size.width + H_GAP;
        maxHeight = Math.max(maxHeight, size.height);
      });

      return {
        nodes: builtNodes,
        edges: builtEdges,
        sinkId: prevId!,
        width: cursorX - H_GAP,
        height: maxHeight,
      };
    }

    // 3. Fallback Code node (coalesce consecutive unknown/code calls cleanly into one Code node)
    if (isCodeFallbackPart(part)) {
      const fragments: string[] = [];
      let upstreamInputs = part.inputs;
      let current: PatternPart = part;
      let isChained = false;

      // Walk backward through consecutive code-fallback chained calls (with no external argument subgraphs)
      while (
        isCodeFallbackPart(current) &&
        (!current.arguments || Object.keys(current.arguments).length === 0)
      ) {
        const frag = partToCodeFragment(current);
        if (frag) fragments.unshift(frag);
        upstreamInputs = current.inputs;
        if (current.inputs.length !== 1) {
          isChained = false;
          break;
        }
        const prev = current.inputs[0];
        // Never absorb __flow_input__ sentinel used for fragment paste
        if (prev.expression === '__flow_input__') {
          isChained = true;
          break;
        }
        if (!isCodeFallbackPart(prev)) {
          isChained = true;
          break;
        }
        current = prev;
      }

      const expression = isChained
        ? `.${fragments.join('.')}`
        : fragments.join('.');

      const id = nextId();
      const data = {
        title: 'Code',
        expression,
        state,
        argumentBranch,
      };
      const selfSize = estimateNodeSize('expression-node', data);

      if (upstreamInputs.length === 0) {
        return {
          nodes: [{ id, type: 'expression-node', position: { x: 0, y: 0 }, data }],
          edges: [],
          sinkId: id,
          width: selfSize.width,
          height: selfSize.height,
        };
      }

      const inputSubtrees = upstreamInputs.map((input) =>
        buildSubtree(input, argumentBranch),
      );
      let leftHeight = 0;
      let leftWidth = 0;
      const positionedNodes: AppNode[] = [];
      const collectedEdges: Edge[] = [];
      for (let i = 0; i < inputSubtrees.length; i++) {
        const subtree = inputSubtrees[i];
        positionedNodes.push(...shiftRootNodes(subtree.nodes, 0, leftHeight));
        collectedEdges.push(...subtree.edges);
        collectedEdges.push(makeEdge(subtree.sinkId, id));
        leftWidth = Math.max(leftWidth, subtree.width);
        leftHeight += subtree.height + (i < inputSubtrees.length - 1 ? V_GAP : 0);
      }
      const totalHeight = Math.max(leftHeight, selfSize.height);
      const selfY = Math.round((totalHeight - selfSize.height) / 2);
      return {
        nodes: [
          ...positionedNodes,
          {
            id,
            type: 'expression-node',
            position: { x: leftWidth + H_GAP, y: selfY },
            data,
          },
        ],
        edges: collectedEdges,
        sinkId: id,
        width: leftWidth + H_GAP + selfSize.width,
        height: totalHeight,
      };
    }

    // 4. Coalesce consecutive simple numeric effect calls into one compact node
    const mergedCalls: StrudelCall[] = [];
    let upstreamInputs = part.inputs;
    if (isSimpleMergeableEffect(part) && part.call) {
      let current: PatternPart = part;
      while (
        isSimpleMergeableEffect(current) &&
        mergedCalls.length < 3 &&
        current.call
      ) {
        mergedCalls.unshift(current.call);
        upstreamInputs = current.inputs;
        const prev = current.inputs[0];
        if (!prev || !isSimpleMergeableEffect(prev)) break;
        current = prev;
      }
    }

    const effectivePart =
      mergedCalls.length > 1
        ? {
            call: mergedCalls[0],
            inputs: upstreamInputs,
            arguments: undefined,
          }
        : part;
    const callsForNode =
      mergedCalls.length > 1
        ? mergedCalls
        : effectivePart.call
          ? [effectivePart.call]
          : undefined;

    const inputSubtrees = effectivePart.inputs.map((input) =>
      buildSubtree(input, argumentBranch),
    );
    const argEntries = Object.entries(effectivePart.arguments ?? {}).map(
      ([argument, value]) => ({
        argument: Number(argument),
        subtree: buildSubtree(value, true),
      }),
    );

    const id = nextId();
    const call = callsForNode?.length === 1 ? callsForNode[0] : undefined;
    const signal =
      effectivePart.expression && signals.includes(effectivePart.expression)
        ? effectivePart.expression
        : undefined;
    const sound = isSoundCall(effectivePart);
    const type =
      signal || sound !== undefined ? 'synth-select-node' : 'effect-call-node';

    const title =
      signal || sound !== undefined
        ? 'Sound'
        : callsForNode && callsForNode.length > 1
          ? callsForNode.map((c) => c.name).join(' · ')
          : (call?.name ?? effectivePart.expression ?? 'Node');

    const data: Record<string, unknown> = {
      title,
      ...(signal ? { signal } : {}),
      ...(sound !== undefined
        ? {
            sound,
            soundCall: call?.name,
            rawSound: call?.rawStrings?.includes(0),
          }
        : {}),
      argumentSlots: argEntries.map((entry) => entry.argument),
      state,
      argumentBranch,
      ...(callsForNode
        ? { calls: callsForNode }
        : { expression: effectivePart.expression }),
    };

    const { width: selfWidth, height: selfHeight } = estimateNodeSize(
      type,
      data,
    );

    const upstreamList = [
      ...inputSubtrees.map((subtree) => ({
        subtree,
        targetHandle: undefined as string | undefined,
      })),
      ...argEntries.map(({ argument, subtree }) => ({
        subtree,
        targetHandle: `argument:${argument}`,
      })),
    ];

    if (upstreamList.length === 0) {
      const leafNode: AppNode = {
        id,
        type,
        position: { x: 0, y: 0 },
        data,
      };
      return {
        nodes: [leafNode],
        edges: [],
        sinkId: id,
        width: selfWidth,
        height: selfHeight,
      };
    }

    let leftHeight = 0;
    let leftWidth = 0;
    const positionedNodes: AppNode[] = [];
    const collectedEdges: Edge[] = [];

    for (let i = 0; i < upstreamList.length; i++) {
      const { subtree, targetHandle } = upstreamList[i];
      const dy = leftHeight;
      positionedNodes.push(...shiftRootNodes(subtree.nodes, 0, dy));
      collectedEdges.push(...subtree.edges);
      collectedEdges.push(makeEdge(subtree.sinkId, id, targetHandle));
      leftWidth = Math.max(leftWidth, subtree.width);
      leftHeight += subtree.height + (i < upstreamList.length - 1 ? V_GAP : 0);
    }

    const totalHeight = Math.max(leftHeight, selfHeight);
    const selfY = Math.round((totalHeight - selfHeight) / 2);
    const selfNode: AppNode = {
      id,
      type,
      position: { x: leftWidth + H_GAP, y: selfY },
      data,
    };

    return {
      nodes: [...positionedNodes, selfNode],
      edges: collectedEdges,
      sinkId: id,
      width: leftWidth + H_GAP + selfWidth,
      height: totalHeight,
    };
  }

  const createdNodes: AppNode[] = [];
  const createdEdges: Edge[] = [];

  let utilityX = originX;
  let utilityHeight = 0;

  for (const sample of samples) {
    const id = nextId();
    const size = estimateNodeSize('samples-node', sample);
    createdNodes.push({
      id,
      type: 'samples-node',
      position: { x: utilityX, y: originY },
      data: {
        title: 'Samples',
        ...sample,
        state,
      },
    });
    utilityX += size.width + 28;
    utilityHeight = Math.max(utilityHeight, size.height);
  }

  if (hydra) {
    const builtHydra = hydraCodeToNodes(hydra, {
      originX: utilityX,
      originY,
      state,
      nextId,
    });
    if (builtHydra) {
      createdNodes.push(...builtHydra.nodes);
      createdEdges.push(...builtHydra.edges);
      utilityX += builtHydra.width + 28;
      utilityHeight = Math.max(utilityHeight, builtHydra.height);
    } else {
      const id = nextId();
      const size = estimateNodeSize('hydra-node', { code: hydra });
      createdNodes.push({
        id,
        type: 'hydra-node',
        position: { x: utilityX, y: originY },
        data: {
          title: 'Hydra Code',
          code: hydra,
          opacity: 0.45,
          state,
        },
      });
      utilityX += size.width + 28;
      utilityHeight = Math.max(utilityHeight, size.height);
    }
  }

  const patternOriginY =
    utilityHeight > 0 ? originY + utilityHeight + 32 : originY;

  let sinkId: string | null = null;

  if (pattern) {
    const built = buildSubtree(pattern);
    const placed = shiftRootNodes(built.nodes, originX, patternOriginY);
    sinkId = built.sinkId;
    if (setup) {
      for (const item of placed) {
        if (item.id === sinkId) item.data.setup = setup;
      }
    }
    createdNodes.push(...placed);
    createdEdges.push(...built.edges);
  }

  const finalCreated = sortNodesParentsFirst(createdNodes);

  return {
    ...(cps === undefined
      ? {}
      : { cpm: String(Number((cps * 60 * beatsPerCycle).toFixed(8))) }),
    ...(metadata && (metadata.title || metadata.author) ? { metadata } : {}),
    nodes: sortNodesParentsFirst(
      nodes.flatMap((item) => (item.id === node.id ? finalCreated : [item])),
    ),
    edges: [
      ...createdEdges,
      ...edges.flatMap((edge) =>
        edge.source === node.id && sinkId
          ? {
              ...edge,
              source: sinkId,
              sourceHandle: null,
            }
          : edge,
      ),
    ],
  };
}
