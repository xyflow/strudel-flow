import { type StrudelCall, serializeLiteral } from './calls';
import { scopeIdForGroup } from '@/components/nodes/effects/scope/scope';
import {
  chordCycleCount,
  generateChordPattern,
  type ChordPadData,
} from '@/components/nodes/instruments/pad/chords';
import {
  generatePattern as generatePadPattern,
  type PadData,
} from '@/components/nodes/instruments/pad/pad';
import type { Edge } from '@xyflow/react';
import { nodeDefinitions, type AppNode } from '@/components/nodes/nodes';
import {
  findConnectedComponents,
  NON_AUDIO_NODE_TYPES,
  orderPatternNodes,
} from '../graph-utils';

let _schedulerNow: (() => number) | null = null;

export function setSchedulerNow(fn: () => number) {
  _schedulerNow = fn;
}

export function getSchedulerNow(): number {
  return _schedulerNow?.() ?? 0;
}

function isSoundSource(node: AppNode): boolean {
  if (node.data.argumentBranch) return false;
  if (node.type === 'synth-select-node') return !node.data.signal;
  if (node.type === 'samples-node') return Boolean(node.data.selected);
  return nodeDefinitions[node.type]?.category === 'Sounds';
}

export function formatNotesComments(notes?: string): string[] {
  if (!notes?.trim()) return [];
  return notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith('//') ? line : `// ${line}`));
}

export function generateOutput(
  nodes: AppNode[],
  edges: Edge[],
  cpm: string,
  options: {
    clipboard?: boolean;
    fragment?: boolean;
    includeTempo?: boolean;
    notes?: string;
  } = {},
): string {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const components = findConnectedComponents(nodes, edges);
  const finalPatterns: { pattern: string; paused: boolean; setup: string }[] = [];

  const globalSamplesSetup = [
    ...new Set(
      nodes
        .filter((node) => node.type === 'samples-node')
        .map((node) => {
          const value =
            typeof node.data.source === 'string'
              ? node.data.source.trim()
              : node.data.sampleMap;
          if (!value) return '';
          return `${options.clipboard ? '' : 'await '}samples(${serializeLiteral(value)});`;
        })
        .filter(Boolean),
    ),
  ];

  for (const componentNodeIds of components) {
    const componentNodes = componentNodeIds
      .map((id) => nodesById.get(id))
      .filter((node): node is AppNode => node !== undefined);
    const ordered = orderPatternNodes(componentNodes, edges);
    const ids = new Set(ordered.map((node) => node.id));
    const internal = edges.filter(
      (edge) => ids.has(edge.source) && ids.has(edge.target),
    );
    const outputs = new Map<string, string>();
    const chordSequences = new Map<
      string,
      { cycles: number; pattern: string }[]
    >();
    const padSequences = new Map<string, string[]>();
    const soundSources = ordered.filter(isSoundSource);
    const allPaused =
      soundSources.length > 0 &&
      soundSources.every((node) => node.data.state === 'paused');

    for (const node of ordered) {
      if (NON_AUDIO_NODE_TYPES.has(node.type)) {
        outputs.set(node.id, '');
        continue;
      }
      const incoming = internal.filter((edge) => edge.target === node.id);
      const audioInputs = incoming.filter(
        (edge) => !edge.targetHandle?.startsWith('argument:'),
      );
      const bindings = incoming.filter((edge) =>
        edge.targetHandle?.startsWith('argument:'),
      );
      const inputs = audioInputs
        .map((edge) => outputs.get(edge.source))
        .filter((value): value is string => Boolean(value));
      const input =
        inputs.length > 1
          ? `stack(${inputs.join(', ')})`
          : (inputs[0] ??
            (options.fragment &&
            nodeDefinitions[node.type]?.category === 'Audio Effects'
              ? '__flow_input__'
              : ''));

      if (node.data.bypassed) {
        outputs.set(node.id, input);
        continue;
      }

      const source = isSoundSource(node);
      const silent = source
        ? !options.clipboard && !allPaused && node.data.state === 'paused'
        : audioInputs.length > 0 && !inputs.length;

      if (node.type === 'chord-node') {
        const prevSeq =
          audioInputs.length === 1
            ? chordSequences.get(audioInputs[0].source)
            : undefined;
        const ownPattern = silent
          ? ''
          : generateChordPattern(node.data as ChordPadData, '');
        const ownEntry = ownPattern
          ? [{ cycles: chordCycleCount(node.data as ChordPadData), pattern: ownPattern }]
          : [];
        if (prevSeq) {
          const combined = [...prevSeq, ...ownEntry];
          chordSequences.set(node.id, combined);
          outputs.set(
            node.id,
            combined.length === 0
              ? ''
              : combined.length === 1
                ? combined[0].pattern
                : `arrange(${combined
                    .map((item) => `[${item.cycles}, ${item.pattern}]`)
                    .join(', ')})`,
          );
          continue;
        }
        if (audioInputs.length === 0) {
          chordSequences.set(node.id, ownEntry);
          outputs.set(node.id, ownPattern);
          continue;
        }
      }

      if (node.type === 'pad-node') {
        const prevSeq =
          audioInputs.length === 1
            ? padSequences.get(audioInputs[0].source)
            : undefined;
        const ownPattern = silent
          ? ''
          : generatePadPattern(node.data as PadData, '');
        const ownEntry = ownPattern ? [ownPattern] : [];
        if (prevSeq) {
          const combined = [...prevSeq, ...ownEntry];
          padSequences.set(node.id, combined);
          outputs.set(
            node.id,
            combined.length === 0
              ? ''
              : combined.length === 1
                ? combined[0]
                : `cat(${combined.join(', ')})`,
          );
          continue;
        }
        if (audioInputs.length === 0) {
          padSequences.set(node.id, ownEntry);
          outputs.set(node.id, ownPattern);
          continue;
        }
      }
      const data =
        bindings.length && Array.isArray(node.data.calls)
          ? {
              ...node.data,
              calls: (node.data.calls as StrudelCall[]).map((call) => ({
                ...call,
                args: call.args.map((arg, index) => {
                  const binding = bindings.find(
                    (edge) => edge.targetHandle === `argument:${index}`,
                  );
                  return binding
                    ? { expression: outputs.get(binding.source) || 'silence' }
                    : arg;
                }),
              })),
            }
          : node.data;
      let nextOutput = '';
      if (!silent) {
        try {
          nextOutput =
            nodeDefinitions[node.type]?.generatePattern(
              data,
              input,
              scopeIdForGroup(componentNodeIds[0]),
            ) ?? input;
        } catch (err) {
          console.warn(`Skipping node ${node.id} (${node.type}):`, err);
          nextOutput = input;
        }
      }
      outputs.set(node.id, nextOutput);
    }
    const sinks = ordered.filter(
      (node) =>
        !NON_AUDIO_NODE_TYPES.has(node.type) &&
        !internal.some((edge) => edge.source === node.id),
    );
    const patterns = sinks
      .map((node) => outputs.get(node.id))
      .filter(Boolean);
    if (patterns.length) {
      const pattern =
        patterns.length === 1
          ? patterns[0]!
          : `stack(${patterns.join(', ')})`;
      const nodeSetup = [
        ...new Set(ordered.map((node) => String(node.data.setup ?? ''))),
      ]
        .filter(Boolean)
        .join('\n');
      finalPatterns.push({ pattern, paused: allPaused, setup: nodeSetup });
    }
  }

  if (finalPatterns.length === 0) return '';

  const noteComments = options.fragment
    ? []
    : formatNotesComments(options.notes);

  if (options.clipboard) {
    if (options.fragment) {
      if (
        finalPatterns.length !== 1 ||
        finalPatterns[0].setup ||
        !finalPatterns[0].pattern.startsWith('__flow_input__.')
      )
        throw new Error('Select one connected chain of effects to copy.');
      return finalPatterns[0].pattern.slice('__flow_input__'.length);
    }
    const setup = [
      ...noteComments,
      ...globalSamplesSetup,
      ...new Set(finalPatterns.map((item) => item.setup).filter(Boolean)),
    ];
    const patterns = finalPatterns.map((item) => item.pattern);
    const pattern =
      patterns.length === 1 ? patterns[0] : `stack(${patterns.join(', ')})`;
    if (options.includeTempo)
      setup.splice(
        noteComments.length,
        0,
        `setcps(${(Number(cpm) || 120) / 240})`,
      );
    return [...setup, pattern].join('\n');
  }

  const sharedSetup = [
    ...new Set(
      finalPatterns
        .filter((item) => !item.paused)
        .map((item) => item.setup.trim())
        .filter(Boolean),
    ),
  ];

  const result = finalPatterns
    .map(({ pattern, paused }) => {
      const line = `$: ${pattern}`;
      return paused
        ? line
            .split('\n')
            .map((part) => `// ${part}`)
            .join('\n')
        : line;
    })
    .join('\n');

  const bpm = Number(cpm) || 120;
  return [
    ...noteComments,
    `setcpm(${bpm}/4)`,
    ...globalSamplesSetup,
    ...sharedSetup,
    result,
  ].join('\n');
}
