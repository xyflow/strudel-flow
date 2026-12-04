import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import { HYDRA_NODE_TYPES } from './hydra/catalog';

export const NON_AUDIO_NODE_TYPES = new Set([
  'samples-node',
  ...HYDRA_NODE_TYPES,
]);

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
  if (ordered.length !== nodes.length)
    throw new Error('Pattern chains cannot contain circular connections.');
  return ordered;
}

export function sortNodesParentsFirst(nodes: AppNode[]): AppNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const depthOf = (node: AppNode): number => {
    let depth = 0;
    let current = node.parentId ? byId.get(node.parentId) : undefined;
    const seen = new Set<string>([node.id]);
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      depth += 1;
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return depth;
  };
  return [...nodes].sort((a, b) => depthOf(a) - depthOf(b));
}

export function getAbsolutePosition(
  node: AppNode,
  byId: Map<string, AppNode>,
): { x: number; y: number } {
  let x = node.position.x;
  let y = node.position.y;
  let parentId = node.parentId;
  const seen = new Set<string>([node.id]);
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) break;
    x += parent.position.x;
    y += parent.position.y;
    parentId = parent.parentId;
  }
  return { x, y };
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
    width:
      node.measured?.width ??
      node.width ??
      styleWidth ??
      (node.type === 'stack-group-node' ? 420 : 260),
    height:
      node.measured?.height ??
      node.height ??
      styleHeight ??
      (node.type === 'stack-group-node' ? 260 : 160),
  };
}

export function collectEffectiveEdges(
  nodes: AppNode[],
  edges: Edge[],
): Edge[] {
  const groupIds = new Set(
    nodes.filter((node) => node.type === 'stack-group-node').map((n) => n.id),
  );
  if (groupIds.size === 0) return edges;

  const synthetic: Edge[] = [];
  for (const node of nodes) {
    if (!node.parentId || !groupIds.has(node.parentId)) continue;
    if (NON_AUDIO_NODE_TYPES.has(node.type)) continue;
    const hasOutgoingAudioEdge = edges.some(
      (edge) =>
        edge.source === node.id && !edge.targetHandle?.startsWith('argument:'),
    );
    const isArgumentBranch = Boolean(node.data.argumentBranch);
    if (!hasOutgoingAudioEdge && !isArgumentBranch) {
      synthetic.push({
        id: `__stack_member__:${node.id}->${node.parentId}`,
        source: node.id,
        target: node.parentId,
        type: 'default',
      });
    }
  }
  return [...edges, ...synthetic];
}

export function findConnectedComponents(
  nodes: AppNode[],
  edges: Edge[],
): string[][] {
  const effectiveEdges = collectEffectiveEdges(nodes, edges);
  const visited = new Set<string>();
  const components: string[][] = [];

  nodes.forEach((node) => {
    if (!visited.has(node.id)) {
      const component: string[] = [];
      dfs(node.id, visited, component, effectiveEdges);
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
