import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import {
  formatHydraCall,
  HYDRA_NODE_TYPES,
  type HydraParamValue,
} from './catalog';
import { orderPatternNodes } from '../graph-utils';

export type CompiledHydraProgram = {
  active: boolean;
  code: string;
  opacity: number;
  ownerNodeIds: string[];
};

export function compileHydraGraph(
  nodes: AppNode[],
  edges: Edge[],
): CompiledHydraProgram {
  const hydraNodes = nodes.filter((node) => HYDRA_NODE_TYPES.has(node.type));
  if (hydraNodes.length === 0) {
    return { active: false, code: '', opacity: 0.45, ownerNodeIds: [] };
  }

  const ids = new Set(hydraNodes.map((n) => n.id));
  const internalEdges = edges.filter(
    (edge) => ids.has(edge.source) && ids.has(edge.target),
  );

  let ordered: AppNode[];
  try {
    ordered = orderPatternNodes(hydraNodes, internalEdges);
  } catch {
    return {
      active: false,
      code: '',
      opacity: 0.45,
      ownerNodeIds: hydraNodes
        .filter((n) => n.type === 'hydra-out-node' || n.type === 'hydra-node')
        .map((n) => n.id),
    };
  }

  const exprs = new Map<string, string>();
  const statements: string[] = [];
  const ownerNodeIds: string[] = [];
  let opacity = 0.45;
  let hasActiveOutput = false;

  for (const node of ordered) {
    const incoming = internalEdges.filter((edge) => edge.target === node.id);
    const primaryEdge = incoming.find(
      (edge) => !edge.targetHandle?.startsWith('argument:'),
    );
    const textureEdge = incoming.find(
      (edge) => edge.targetHandle === 'argument:0',
    );
    const primary = primaryEdge ? exprs.get(primaryEdge.source) ?? '' : '';
    const texture = textureEdge ? exprs.get(textureEdge.source) ?? '' : '';

    if (node.type === 'hydra-source-node') {
      const op = String(node.data.op ?? 'osc');
      const params = (node.data.params ?? {}) as Record<string, HydraParamValue>;
      const buffer = String(node.data.buffer ?? 's0');
      exprs.set(node.id, formatHydraCall(op, params, { buffer }));
      continue;
    }

    if (
      node.type === 'hydra-color-node' ||
      node.type === 'hydra-geometry-node'
    ) {
      const op = String(
        node.data.op ??
          (node.type === 'hydra-color-node' ? 'color' : 'rotate'),
      );
      const params = (node.data.params ?? {}) as Record<string, HydraParamValue>;
      const call = formatHydraCall(op, params);
      exprs.set(node.id, primary ? `${primary}.${call}` : '');
      continue;
    }

    if (node.type === 'hydra-mod-node') {
      const op = String(node.data.op ?? 'modulate');
      const params = (node.data.params ?? {}) as Record<string, HydraParamValue>;
      if (!primary) {
        exprs.set(node.id, '');
        continue;
      }
      if (!texture) {
        // Pass through cleanly until second input is connected
        exprs.set(node.id, primary);
        continue;
      }
      const call = formatHydraCall(op, params, { textureInput: texture });
      exprs.set(node.id, `${primary}.${call}`);
      continue;
    }

    if (node.type === 'hydra-out-node') {
      if (node.data.state === 'paused') continue;
      ownerNodeIds.push(node.id);
      if (
        typeof node.data.opacity === 'number' &&
        Number.isFinite(node.data.opacity)
      ) {
        opacity = node.data.opacity;
      }
      const buffer = String(node.data.buffer ?? 'o0');
      if (primary) {
        hasActiveOutput = true;
        statements.push(
          buffer === 'o0' ? `${primary}.out()` : `${primary}.out(${buffer})`,
        );
      }
      continue;
    }

    if (node.type === 'hydra-node') {
      if (node.data.state === 'paused') continue;
      const rawCode =
        typeof node.data.code === 'string' ? node.data.code.trim() : '';
      if (!rawCode) continue;
      ownerNodeIds.push(node.id);
      hasActiveOutput = true;
      if (
        typeof node.data.opacity === 'number' &&
        Number.isFinite(node.data.opacity)
      ) {
        opacity = node.data.opacity;
      }
      statements.push(rawCode);
    }
  }

  // Auto-output any Hydra sink chain that isn't already wired into an Output node
  if (!hasActiveOutput) {
    const explicitOutExists = hydraNodes.some(
      (n) => n.type === 'hydra-out-node' || n.type === 'hydra-node',
    );
    if (!explicitOutExists) {
      const sinks = ordered.filter(
        (node) =>
          node.type !== 'hydra-out-node' &&
          node.type !== 'hydra-node' &&
          node.data.state !== 'paused' &&
          !internalEdges.some((edge) => edge.source === node.id),
      );
      const lastSink = sinks[sinks.length - 1];
      const expr = lastSink ? exprs.get(lastSink.id) : '';
      if (lastSink && expr) {
        hasActiveOutput = true;
        ownerNodeIds.push(lastSink.id);
        statements.push(`${expr}.out()`);
      }
    }
  }

  return {
    active: hasActiveOutput,
    code: statements.join('\n'),
    opacity,
    ownerNodeIds,
  };
}
