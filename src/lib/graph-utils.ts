import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import { HYDRA_NODE_TYPES } from './hydra/catalog';

export const NON_AUDIO_NODE_TYPES = new Set([...HYDRA_NODE_TYPES]);

export function orderPatternNodes(nodes: AppNode[], edges: Edge[]): AppNode[] {
  const ids = new Set(nodes.map((node) => node.id));
  const connections = edges.filter(
    (edge) => ids.has(edge.source) && ids.has(edge.target),
  );
  const indegrees = new Map(nodes.map((node) => [node.id, 0]));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (const edge of connections)
    indegrees.set(edge.target, indegrees.get(edge.target)! + 1);
  const ready = nodes.filter((node) => indegrees.get(node.id) === 0);
  const ordered: AppNode[] = [];
  for (let index = 0; index < ready.length; index++) {
    const node = ready[index];
    ordered.push(node);
    for (const edge of connections.filter((edge) => edge.source === node.id)) {
      const remaining = indegrees.get(edge.target)! - 1;
      indegrees.set(edge.target, remaining);
      if (remaining === 0) ready.push(byId.get(edge.target)!);
    }
  }
  if (ordered.length !== nodes.length) {
    const seen = new Set(ordered.map((node) => node.id));
    for (const node of nodes) {
      if (!seen.has(node.id)) ordered.push(node);
    }
  }
  return ordered;
}

export function getNodeDimensions(node: AppNode): {
  width: number;
  height: number;
} {
  const styleWidth =
    typeof node.style?.width === 'number' ? node.style.width : undefined;
  const styleHeight =
    typeof node.style?.height === 'number' ? node.style.height : undefined;
  return {
    width: node.measured?.width ?? node.width ?? styleWidth ?? 260,
    height: node.measured?.height ?? node.height ?? styleHeight ?? 160,
  };
}

export function findConnectedComponents(
  nodes: AppNode[],
  edges: Edge[],
): string[][] {
  const visited = new Set<string>();
  const components: string[][] = [];

  nodes.forEach((node) => {
    if (!visited.has(node.id)) {
      const component: string[] = [];
      dfs(node.id, visited, component, edges);
      if (component.length > 0) {
        components.push(component);
      }
    }
  });

  return components;
}

function dfs(
  nodeId: string,
  visited: Set<string>,
  component: string[],
  edges: Edge[],
) {
  visited.add(nodeId);
  component.push(nodeId);

  edges.forEach((edge) => {
    if (edge.source === nodeId && !visited.has(edge.target)) {
      dfs(edge.target, visited, component, edges);
    } else if (edge.target === nodeId && !visited.has(edge.source)) {
      dfs(edge.source, visited, component, edges);
    }
  });
}
