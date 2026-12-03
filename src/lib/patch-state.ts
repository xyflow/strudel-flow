import { useAppStore } from '@/store/app-store';
import { nodeTypes, type AppNode } from '@/components/nodes/registry';
import { sortNodesParentsFirst } from './graph-utils';
import type { ProjectState } from './project-state';

export function capturePatch(): ProjectState {
  const {
    name,
    author,
    description,
    nodes,
    edges,
    theme,
    cpm,
    bpc,
  } = useAppStore.getState();
  return {
    name: name.trim() || 'Untitled patch',
    author: author.trim(),
    description: description.trim(),
    nodes: nodes.map(
      ({ id, type, position, data, parentId, extent, style, width, height }) => ({
        id,
        type,
        position,
        data,
        ...(parentId ? { parentId } : {}),
        ...(extent ? { extent } : {}),
        ...(style ? { style } : {}),
        ...(width !== undefined ? { width } : {}),
        ...(height !== undefined ? { height } : {}),
      }),
    ),
    edges: edges.map(
      ({ id, source, target, sourceHandle, targetHandle, type }) => ({
        id,
        source,
        target,
        sourceHandle,
        targetHandle,
        type,
      }),
    ),
    theme,
    cpm,
    bpc,
  };
}

export function applyPatch(state: ProjectState): boolean {
  if (
    state.nodes.some(
      (node) =>
        !Object.prototype.hasOwnProperty.call(nodeTypes, node.type ?? ''),
    )
  )
    return false;
  useAppStore.setState({
    graphRevision: useAppStore.getState().graphRevision + 1,
    name: state.name ?? 'Untitled patch',
    author: state.author ?? '',
    description: state.description ?? '',
    nodes: sortNodesParentsFirst(state.nodes as AppNode[]),
    edges: state.edges,
    theme: state.theme,
    cpm: state.cpm,
    bpc: state.bpc ?? '4',
    isPlaying: false,
    error: null,
  });
  return true;
}
