import { parseChordProgressionSections } from '@/components/nodes/instruments/chord/chord';
import {
  parseScaleString,
  type ScaleData,
} from '@/components/nodes/effects/scale/scale';
import {
  parseDegreeMiniToPads,
  parsePitchedMiniToPadVoices,
} from './mini-to-pad';
import { hydraCodeToNodes } from '../hydra/to-nodes';
import {
  isExpressionValue,
  serializeCalls,
  signals,
  type StrudelCall,
} from './calls';
import { expressionControls } from './expression-controls';
import { hasMiniSyntax, parseMiniNotation } from './mini-notation';
import { nanoid } from 'nanoid';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import {
  parsePatternProgram,
  type ParsedProgramMetadata,
  type PatternPart,
} from './parse';

type Built = {
  nodes: AppNode[];
  edges: Edge[];
  sinkIds: string[];
  width: number;
  height: number;
};

const H_GAP = 48;
const V_GAP = 24;

function isSoundCall(part: PatternPart): string | undefined {
  const c = part.call;
  if (!c || (part.arguments && Object.keys(part.arguments).length > 0)) {
    return undefined;
  }
  if (
    ['s', 'sound'].includes(c.name) &&
    c.args.length === 1 &&
    typeof c.args[0] === 'string'
  ) {
    return c.args[0];
  }
  if (c.name === 'piano' && c.args.length === 0) {
    return 'piano';
  }
  return undefined;
}

function isDegreePadCall(part: PatternPart) {
  const c = part.call;
  return part.inputs.length === 0 &&
    c?.name === 'n' &&
    c.args.length === 1 &&
    typeof c.args[0] === 'string'
    ? parseDegreeMiniToPads(c.args[0])
    : null;
}

function isNotePadCall(part: PatternPart) {
  const c = part.call;
  return part.inputs.length === 0 &&
    c?.name === 'note' &&
    c.args.length === 1 &&
    typeof c.args[0] === 'string'
    ? parsePitchedMiniToPadVoices(c.args[0])
    : null;
}

function isChordCall(part: PatternPart) {
  const c = part.call;
  return part.inputs.length === 0 &&
    c?.name === 'note' &&
    c.args.length === 1 &&
    typeof c.args[0] === 'string'
    ? parseChordProgressionSections(c.args[0])
    : null;
}

function isScaleCall(part: PatternPart): ScaleData | null {
  const c = part.call;
  if (
    !c ||
    c.name !== 'scale' ||
    c.args.length !== 1 ||
    typeof c.args[0] !== 'string' ||
    (part.arguments && Object.keys(part.arguments).length > 0)
  ) {
    return null;
  }
  return parseScaleString(c.args[0]);
}

/** True when CallControls can render this call visually (knobs, mini-notation, bank, note, signal). */
function hasVisualControl(part: PatternPart): boolean {
  const c = part.call;
  if (!c || part.inputs.length !== 1 || c.args.length !== 1) return false;
  if (part.arguments && Object.keys(part.arguments).length > 0) return false;
  const arg = c.args[0];
  if (typeof arg === 'number' || typeof arg === 'boolean') return true;
  if (typeof arg === 'string') {
    if (c.name === 'bank' && /^[\w-]+$/.test(arg)) return true;
    if (['anchor', 'note'].includes(c.name) && /^[a-gA-G][#b]?-?\d$/.test(arg)) return true;
    return hasMiniSyntax(arg) && parseMiniNotation(arg) !== null;
  }
  if (isExpressionValue(arg)) {
    return expressionControls(arg.expression, c.name).length > 0;
  }
  return false;
}

function isScalarKnobCall(part: PatternPart): boolean {
  return (
    hasVisualControl(part) &&
    Boolean(part.call) &&
    typeof part.call!.args[0] === 'number'
  );
}

function isCodeFallback(part: PatternPart): boolean {
  if (part.call?.name === 'stack' && part.inputs.length > 0) return false;
  if (part.expression !== undefined) return !signals.includes(part.expression);
  if (isSoundCall(part) !== undefined) return false;
  if (isChordCall(part) !== null) return false;
  if (isDegreePadCall(part) !== null) return false;
  if (isNotePadCall(part) !== null) return false;
  if (isScaleCall(part) !== null) return false;
  return !hasVisualControl(part);
}

function estimateSize(type: string, data: Record<string, unknown>) {
  if (type === 'pad-node') {
    const steps = typeof data.steps === 'number' ? data.steps : 8;
    return { width: Math.max(240, steps * 48 + 36), height: 430 };
  }
  if (type === 'chord-node') {
    const bars = Array.isArray(data.chordBars) ? data.chordBars.length : 4;
    return { width: 312, height: Math.max(296, Math.ceil((bars + 1) / 4) * 44 + 250) };
  }
  if (type === 'scale-node') return { width: 256, height: 184 };
  if (type === 'synth-select-node') return { width: 248, height: 184 };
  if (type === 'samples-node') return { width: 280, height: 112 };
  if (type === 'hydra-node') return { width: 320, height: 240 };
  if (type === 'expression-node') {
    const text = String(data.expression ?? '');
    const lines = Math.min(6, Math.max(2, Math.ceil(text.length / 32), text.split('\n').length));
    return { width: 280, height: Math.max(122, lines * 22 + 80) };
  }
  const calls = Array.isArray(data.calls) ? (data.calls as StrudelCall[]) : [];
  const hasKnobs = calls.some((c) =>
    c.args.some((a) => typeof a === 'number' || isExpressionValue(a)),
  );
  const cols = Math.min(3, Math.max(1, calls.length));
  return {
    width: Math.max(236, cols * 102 + 48),
    height: hasKnobs ? 172 : 136,
  };
}

function shiftRoots(nodes: AppNode[], dx: number, dy: number): AppNode[] {
  return nodes.map((n) =>
    n.parentId ? n : { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } },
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
  if (edges.some((e) => e.target === node.id))
    throw new Error('Cannot replace a node with an input.');

  const { pattern, setup, samples, cps, hydra, metadata } =
    parsePatternProgram(code);

  const others = nodes.filter((n) => n.id !== node.id);
  const originX = node.position.x;
  const originY = others.length
    ? Math.max(node.position.y, ...others.map((n) => n.position.y + (n.measured?.height ?? 200) + 48))
    : node.position.y;
  const state = node.data.state ?? 'running';

  let usedFirst = false;
  const nextId = () => (usedFirst ? nanoid() : ((usedFirst = true), node.id));
  const makeEdge = (source: string, target: string, targetHandle?: string): Edge => ({
    id: nanoid(),
    source,
    target,
    type: 'default',
    ...(targetHandle ? { targetHandle } : {}),
  });

  function attachUpstreams(
    id: string,
    type: string,
    data: Record<string, unknown>,
    upstreams: { subtree: Built; handle?: string }[],
  ): Built {
    const size = estimateSize(type, data);
    if (upstreams.length === 0) {
      return {
        nodes: [{ id, type, position: { x: 0, y: 0 }, data }],
        edges: [],
        sinkIds: [id],
        width: size.width,
        height: size.height,
      };
    }
    let leftW = 0;
    let leftH = 0;
    const placed: AppNode[] = [];
    const newEdges: Edge[] = [];
    upstreams.forEach(({ subtree, handle }, i) => {
      placed.push(...shiftRoots(subtree.nodes, 0, leftH));
      newEdges.push(
        ...subtree.edges,
        ...subtree.sinkIds.map((sinkId) => makeEdge(sinkId, id, handle)),
      );
      leftW = Math.max(leftW, subtree.width);
      leftH += subtree.height + (i < upstreams.length - 1 ? V_GAP : 0);
    });
    const height = Math.max(leftH, size.height);
    return {
      nodes: [...placed, { id, type, position: { x: leftW + H_GAP, y: Math.round((height - size.height) / 2) }, data }],
      edges: newEdges,
      sinkIds: [id],
      width: leftW + H_GAP + size.width,
      height,
    };
  }

  function build(part: PatternPart, argumentBranch = false): Built {
    // 1. stack(...) -> parallel lanes (multiple sinks wired into downstream or top-level)
    if (part.call?.name === 'stack' && part.inputs.length > 0) {
      if (part.inputs.length === 1) return build(part.inputs[0], argumentBranch);
      const children = part.inputs.map((inp) => build(inp, argumentBranch));
      let y = 0;
      let maxW = 0;
      const childNodes: AppNode[] = [];
      const childEdges: Edge[] = [];
      const sinkIds: string[] = [];
      for (const child of children) {
        maxW = Math.max(maxW, child.width);
        childNodes.push(...shiftRoots(child.nodes, 0, y));
        childEdges.push(...child.edges);
        sinkIds.push(...child.sinkIds);
        y += child.height + V_GAP;
      }
      return {
        nodes: childNodes,
        edges: childEdges,
        sinkIds,
        width: maxW,
        height: Math.max(0, y - V_GAP),
      };
    }

    // 2. Pitched chord progression -> sequential Chord nodes
    const sections = isChordCall(part);
    if (sections) {
      const builtNodes: AppNode[] = [];
      const builtEdges: Edge[] = [];
      let x = 0;
      let maxH = 0;
      let prevId = '';
      sections.forEach((bars, i) => {
        const id = nextId();
        const data = { title: sections.length > 1 ? `Chords ${i + 1}` : 'Chords', chordBars: bars, state };
        const size = estimateSize('chord-node', data);
        builtNodes.push({ id, type: 'chord-node', position: { x, y: 0 }, data });
        if (prevId) builtEdges.push(makeEdge(prevId, id));
        prevId = id;
        x += size.width + H_GAP;
        maxH = Math.max(maxH, size.height);
      });
      return { nodes: builtNodes, edges: builtEdges, sinkIds: [prevId], width: x - H_GAP, height: maxH };
    }

    // 2a. n("...") mini-notation -> Pad node(s)
    const degreePads = isDegreePadCall(part);
    if (degreePads) {
      const builtNodes: AppNode[] = [];
      const builtEdges: Edge[] = [];
      let x = 0;
      let maxH = 0;
      let prevId = '';
      degreePads.forEach((padData, i) => {
        const id = nextId();
        const data = {
          title: degreePads.length > 1 ? `Pad ${i + 1}` : 'Pad',
          icon: 'Grid3x3' as const,
          ...padData,
          state,
        };
        const size = estimateSize('pad-node', data);
        builtNodes.push({ id, type: 'pad-node', position: { x, y: 0 }, data });
        if (prevId) builtEdges.push(makeEdge(prevId, id));
        prevId = id;
        x += size.width + H_GAP;
        maxH = Math.max(maxH, size.height);
      });
      return {
        nodes: builtNodes,
        edges: builtEdges,
        sinkIds: [prevId],
        width: x - H_GAP,
        height: maxH,
      };
    }

    // 2b. note("...") mini-notation -> Pad(s) + Scale node(s)
    const noteVoices = isNotePadCall(part);
    if (noteVoices) {
      const builtNodes: AppNode[] = [];
      const builtEdges: Edge[] = [];
      const sinkIds: string[] = [];
      let y = 0;
      let maxW = 0;

      for (const voice of noteVoices) {
        if (voice.kind === 'pad') {
          let x = 0;
          let laneH = 0;
          let prevId = '';
          voice.pads.forEach((padData, i) => {
            const id = nextId();
            const data = {
              title: voice.pads.length > 1 ? `Pad ${i + 1}` : 'Pad',
              icon: 'Grid3x3' as const,
              ...padData,
              state,
            };
            const size = estimateSize('pad-node', data);
            builtNodes.push({ id, type: 'pad-node', position: { x, y }, data });
            if (prevId) builtEdges.push(makeEdge(prevId, id));
            prevId = id;
            x += size.width + H_GAP;
            laneH = Math.max(laneH, size.height);
          });

          const scaleId = nextId();
          const scaleData = {
            title: 'Scale',
            icon: 'Music' as const,
            ...voice.scale,
            state,
          };
          const scaleSize = estimateSize('scale-node', scaleData);
          builtNodes.push({
            id: scaleId,
            type: 'scale-node',
            position: {
              x,
              y: y + Math.round((laneH - scaleSize.height) / 2),
            },
            data: scaleData,
          });
          if (prevId) builtEdges.push(makeEdge(prevId, scaleId));
          sinkIds.push(scaleId);
          maxW = Math.max(maxW, x + scaleSize.width);
          y += Math.max(laneH, scaleSize.height) + V_GAP;
        } else {
          const id = nextId();
          const data = {
            title: 'note',
            calls: [{ name: 'note', args: [voice.pattern] }],
            state,
          };
          const size = estimateSize('pattern-call-node', data);
          builtNodes.push({
            id,
            type: 'pattern-call-node',
            position: { x: 0, y },
            data,
          });
          sinkIds.push(id);
          maxW = Math.max(maxW, size.width);
          y += size.height + V_GAP;
        }
      }

      return {
        nodes: builtNodes,
        edges: builtEdges,
        sinkIds,
        width: maxW,
        height: Math.max(0, y - V_GAP),
      };
    }

    // 2c. Scale call -> Scale node
    const scaleData = isScaleCall(part);
    if (scaleData) {
      return attachUpstreams(
        nextId(),
        'scale-node',
        { title: 'Scale', ...scaleData, state, argumentBranch },
        part.inputs.map((inp) => ({ subtree: build(inp, argumentBranch) })),
      );
    }

    // 3. Code fallback (coalesce consecutive non-visual calls into one clean Code node)
    if (isCodeFallback(part)) {
      const frags: string[] = [];
      let cur = part;
      let upstreams = part.inputs;
      let chained = false;
      while (isCodeFallback(cur) && (!cur.arguments || Object.keys(cur.arguments).length === 0)) {
        const frag = cur.expression ?? (cur.call ? serializeCalls([cur.call]) : '');
        if (frag) frags.unshift(frag);
        upstreams = cur.inputs;
        if (cur.inputs.length !== 1) {
          chained = false;
          break;
        }
        const prev = cur.inputs[0];
        if (prev.expression === '__flow_input__' || !isCodeFallback(prev)) {
          chained = true;
          break;
        }
        cur = prev;
      }
      const expression = chained ? `.${frags.join('.')}` : frags.join('.');
      return attachUpstreams(
        nextId(),
        'expression-node',
        { title: 'Code', expression, state, argumentBranch },
        upstreams.map((inp) => ({ subtree: build(inp, argumentBranch) })),
      );
    }

    // 4. Merge up to 3 consecutive scalar knob calls (e.g. lpf · lpa · lpenv)
    const merged: StrudelCall[] = [];
    let upstreamInputs = part.inputs;
    if (isScalarKnobCall(part) && part.call) {
      let cur = part;
      while (isScalarKnobCall(cur) && merged.length < 3 && cur.call) {
        merged.unshift(cur.call);
        upstreamInputs = cur.inputs;
        const prev = cur.inputs[0];
        if (!prev || !isScalarKnobCall(prev)) break;
        cur = prev;
      }
    }

    const calls = merged.length > 1 ? merged : part.call ? [part.call] : undefined;
    const singleCall = calls?.length === 1 ? calls[0] : undefined;
    const signal = part.expression && signals.includes(part.expression) ? part.expression : undefined;
    const sound = merged.length <= 1 ? isSoundCall(part) : undefined;
    const type = signal || sound !== undefined ? 'synth-select-node' : 'effect-call-node';
    const title =
      signal || sound !== undefined
        ? 'Sound'
        : calls && calls.length > 1
          ? calls.map((c) => c.name).join(' · ')
          : (singleCall?.name ?? part.expression ?? 'Node');

    const argEntries = Object.entries(merged.length > 1 ? {} : (part.arguments ?? {})).map(
      ([idx, val]) => ({ idx: Number(idx), subtree: build(val, true) }),
    );

    const data: Record<string, unknown> = {
      title,
      ...(signal ? { signal } : {}),
      ...(sound !== undefined ? { sound, soundCall: singleCall?.name, rawSound: singleCall?.rawStrings?.includes(0) } : {}),
      argumentSlots: argEntries.map((a) => a.idx),
      state,
      argumentBranch,
      ...(calls ? { calls } : { expression: part.expression }),
    };

    return attachUpstreams(nextId(), type, data, [
      ...upstreamInputs.map((inp) => ({ subtree: build(inp, argumentBranch) })),
      ...argEntries.map((a) => ({ subtree: a.subtree, handle: `argument:${a.idx}` })),
    ]);
  }

  const createdNodes: AppNode[] = [];
  const createdEdges: Edge[] = [];
  let utilX = originX;
  let utilH = 0;

  for (const sample of samples) {
    const size = estimateSize('samples-node', sample);
    createdNodes.push({
      id: nextId(),
      type: 'samples-node',
      position: { x: utilX, y: originY },
      data: { title: 'Samples', ...sample, state },
    });
    utilX += size.width + 28;
    utilH = Math.max(utilH, size.height);
  }

  if (hydra) {
    const builtHydra = hydraCodeToNodes(hydra, { originX: utilX, originY, state, nextId });
    if (builtHydra) {
      createdNodes.push(...builtHydra.nodes);
      createdEdges.push(...builtHydra.edges);
      utilX += builtHydra.width + 28;
      utilH = Math.max(utilH, builtHydra.height);
    } else {
      const size = estimateSize('hydra-node', { code: hydra });
      createdNodes.push({
        id: nextId(),
        type: 'hydra-node',
        position: { x: utilX, y: originY },
        data: { title: 'Hydra Code', code: hydra, opacity: 0.45, state },
      });
      utilX += size.width + 28;
      utilH = Math.max(utilH, size.height);
    }
  }

  const patternY = utilH > 0 ? originY + utilH + 32 : originY;
  let sinkIds: string[] = [];

  if (pattern) {
    const built = build(pattern);
    const placed = shiftRoots(built.nodes, originX, patternY);
    sinkIds = built.sinkIds;
    if (setup && sinkIds[0]) {
      for (const item of placed) if (item.id === sinkIds[0]) item.data.setup = setup;
    }
    createdNodes.push(...placed);
    createdEdges.push(...built.edges);
  }

  return {
    ...(cps === undefined ? {} : { cpm: String(Number((cps * 60 * beatsPerCycle).toFixed(8))) }),
    ...(metadata && (metadata.title || metadata.author) ? { metadata } : {}),
    nodes: nodes.flatMap((n) => (n.id === node.id ? createdNodes : [n])),
    edges: [
      ...createdEdges,
      ...edges.flatMap((e) =>
        e.source === node.id && sinkIds.length
          ? sinkIds.map((id, idx) => ({
              ...e,
              id: idx === 0 ? e.id : nanoid(),
              source: id,
              sourceHandle: null,
            }))
          : [e],
      ),
    ],
  };
}
