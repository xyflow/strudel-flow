import type { GraphSnapshot } from './graph-history';

export function copySelectedNodes(graph: GraphSnapshot): GraphSnapshot | null {
  const selected = graph.nodes.filter((node) => node.selected);
  if (!selected.length) return null;
  const ids = new Set(selected.map((node) => node.id));
  let added = true;
  while (added) {
    added = false;
    for (const node of graph.nodes) {
      if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
        ids.add(node.id);
        added = true;
      }
    }
  }
  const nodes = graph.nodes.filter((node) => ids.has(node.id));
  return structuredClone({
    nodes,
    edges: graph.edges.filter(
      (edge) => ids.has(edge.source) && ids.has(edge.target),
    ),
  });
}
