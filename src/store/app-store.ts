import { create } from 'zustand';
import {
  addEdge,
  type OnConnect,
  type OnEdgesChange,
  type OnNodesChange,
  type Edge,
} from '@xyflow/react';
import { nanoid } from 'nanoid';

import type { AppNode } from '@/components/nodes/registry';
import { initialEdges, initialNodes } from '@/data/workflow-data';
import {
  findConnectedComponents,
  getAbsolutePosition,
  getNodeDimensions,
  sortNodesParentsFirst,
} from '@/lib/graph-utils';

type AppState = {
  name: string;
  author: string;
  description: string;
  graphRevision: number;
  nodes: AppNode[];
  edges: Edge[];
  theme: string;
  cpm: string;
  bpc: string;
  pattern: string;
  isPlaying: boolean;
  error: string | null;
};

type AppActions = {
  setCpm: (cpm: string) => void;
  setBpc: (bpc: string) => void;
  setPattern: (pattern: string) => void;
  toggle: () => void;
  setError: (error: string | null) => void;
  onNodesChange: OnNodesChange<AppNode>;
  removeNode: (nodeId: string) => void;
  ungroupNode: (groupId: string) => void;
  groupSelectedNodes: () => void;
  reparentNode: (
    nodeId: string,
    parentId: string | undefined,
    position: { x: number; y: number },
  ) => void;
  setGroupState: (nodeId: string, state: 'running' | 'paused') => void;
  updateNodeData: (nodeId: string, updates: Record<string, unknown>) => void;
  onConnect: OnConnect;
  setTheme: (theme: string) => void;
  onEdgesChange: OnEdgesChange<Edge>;
};

type AppStore = AppState & AppActions;

function collectDescendants(rootId: string, nodes: AppNode[]): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const node of nodes) {
      if (node.parentId && result.has(node.parentId) && !result.has(node.id)) {
        result.add(node.id);
        added = true;
      }
    }
  }
  return result;
}

export const useAppStore = create<AppStore>()((set, get) => ({
  graphRevision: 0,
  name: 'Untitled patch',
  author: '',
  description: '',
  nodes: initialNodes,
  edges: initialEdges,
  theme: 'caffeine',
  cpm: '120',
  bpc: '4',
  pattern: '',
  isPlaying: false,
  error: null,
  setCpm: (cpm) => set({ cpm }),
  setBpc: (bpc) => set({ bpc }),
  setPattern: (pattern) => set({ pattern }),
  toggle: () =>
    set((state) => ({ isPlaying: !state.isPlaying, error: null })),
  setError: (error) => set({ error, ...(error ? { isPlaying: false } : {}) }),

  onNodesChange: (changes) =>
    set((state) => ({
      nodes: sortNodesParentsFirst(changes.applyTo(state.nodes)),
    })),

  removeNode: (nodeId) =>
    set((state) => {
      const removedIds = collectDescendants(nodeId, state.nodes);
      return {
        nodes: state.nodes.filter((node) => !removedIds.has(node.id)),
        edges: state.edges.filter(
          (edge) =>
            !removedIds.has(edge.source) && !removedIds.has(edge.target),
        ),
      };
    }),

  ungroupNode: (groupId) =>
    set((state) => {
      const group = state.nodes.find((node) => node.id === groupId);
      if (!group) return state;
      const nodes = state.nodes
        .filter((node) => node.id !== groupId)
        .map((node) => {
          if (node.parentId !== groupId) return node;
          const next = {
            ...node,
            position: {
              x: node.position.x + group.position.x,
              y: node.position.y + group.position.y,
            },
          };
          if (group.parentId) {
            next.parentId = group.parentId;
          } else {
            delete next.parentId;
            delete next.extent;
          }
          return next;
        });
      return {
        nodes: sortNodesParentsFirst(nodes),
        edges: state.edges.filter(
          (edge) => edge.source !== groupId && edge.target !== groupId,
        ),
      };
    }),

  groupSelectedNodes: () =>
    set((state) => {
      const selected = state.nodes.filter((node) => node.selected);
      if (selected.length === 0) return state;
      const selectedIds = new Set(selected.map((node) => node.id));
      // Only group top-most selected items (skip children whose ancestor is also selected)
      const roots = selected.filter(
        (node) => !node.parentId || !selectedIds.has(node.parentId),
      );
      if (roots.length === 0) return state;
      const byId = new Map(state.nodes.map((node) => [node.id, node]));
      const sharedParentId = roots.every(
        (node) => node.parentId === roots[0].parentId,
      )
        ? roots[0].parentId
        : undefined;
      const parentAbs =
        sharedParentId && byId.has(sharedParentId)
          ? getAbsolutePosition(byId.get(sharedParentId)!, byId)
          : { x: 0, y: 0 };

      const bounds = roots.map((node) => {
        const abs = getAbsolutePosition(node, byId);
        const dim = getNodeDimensions(node);
        return { node, abs, dim };
      });
      const padX = 28;
      const padTop = 56;
      const padBottom = 28;
      const minX = Math.min(...bounds.map((b) => b.abs.x));
      const minY = Math.min(...bounds.map((b) => b.abs.y));
      const maxX = Math.max(...bounds.map((b) => b.abs.x + b.dim.width));
      const maxY = Math.max(...bounds.map((b) => b.abs.y + b.dim.height));

      const groupAbsX = minX - padX;
      const groupAbsY = minY - padTop;
      const groupWidth = Math.max(320, maxX - minX + padX * 2);
      const groupHeight = Math.max(200, maxY - minY + padTop + padBottom);
      const groupId = nanoid();

      const groupNode: AppNode = {
        id: groupId,
        type: 'stack-group-node',
        selected: true,
        ...(sharedParentId ? { parentId: sharedParentId } : {}),
        position: {
          x: groupAbsX - parentAbs.x,
          y: groupAbsY - parentAbs.y,
        },
        style: { width: groupWidth, height: groupHeight },
        data: {
          title: 'Stack',
          icon: 'Layers',
          state: 'running',
        },
      };

      const rootIds = new Set(roots.map((node) => node.id));
      const updatedNodes = state.nodes.map((node) => {
        if (!rootIds.has(node.id)) return { ...node, selected: false };
        const abs = getAbsolutePosition(node, byId);
        return {
          ...node,
          selected: false,
          parentId: groupId,
          position: {
            x: abs.x - groupAbsX,
            y: abs.y - groupAbsY,
          },
        };
      });

      return {
        nodes: sortNodesParentsFirst([...updatedNodes, groupNode]),
      };
    }),

  reparentNode: (nodeId, parentId, position) =>
    set((state) => {
      const dragged = state.nodes.find((n) => n.id === nodeId);
      const draggedDim = dragged ? getNodeDimensions(dragged) : { width: 260, height: 160 };
      const clampedPos = parentId
        ? { x: Math.max(16, position.x), y: Math.max(48, position.y) }
        : position;

      const updated = state.nodes.map((node) => {
        if (node.id === nodeId) {
          const next: AppNode = { ...node, position: clampedPos };
          if (parentId) {
            next.parentId = parentId;
          } else {
            delete next.parentId;
            delete next.extent;
          }
          return next;
        }
        if (parentId && node.id === parentId) {
          const dim = getNodeDimensions(node);
          const neededW = clampedPos.x + draggedDim.width + 24;
          const neededH = clampedPos.y + draggedDim.height + 24;
          if (neededW > dim.width || neededH > dim.height) {
            return {
              ...node,
              style: {
                ...node.style,
                width: Math.max(dim.width, neededW),
                height: Math.max(dim.height, neededH),
              },
            };
          }
        }
        return node;
      });
      return { nodes: sortNodesParentsFirst(updated) };
    }),

  setGroupState: (nodeId, playbackState) =>
    set((state) => {
      const group = new Set(
        findConnectedComponents(state.nodes, state.edges).find((ids) =>
          ids.includes(nodeId),
        ) ?? [nodeId],
      );
      return {
        nodes: state.nodes.map((node) =>
          group.has(node.id)
            ? { ...node, data: { ...node.data, state: playbackState } }
            : node,
        ),
      };
    }),

  onEdgesChange: (changes) =>
    set((state) => ({ edges: changes.applyTo(state.edges) })),

  onConnect: (connection) => {
    if (connection.source === connection.target) return;
    const { source, target, sourceHandle, targetHandle } = connection;
    set({
      edges: addEdge(
        {
          id: `${source}-${target}`,
          source,
          target,
          type: 'default',
          ...(sourceHandle ? { sourceHandle } : {}),
          ...(targetHandle ? { targetHandle } : {}),
        },
        get().edges,
      ),
    });
  },

  setTheme: (theme) => set({ theme }),

  updateNodeData: (nodeId, updates) =>
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === nodeId
          ? { ...node, data: { ...node.data, ...updates } }
          : node,
      ),
    })),
}));
