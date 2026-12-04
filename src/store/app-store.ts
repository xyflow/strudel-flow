import { create } from 'zustand';
import { nanoid } from 'nanoid';
import {
  addEdge,
  type OnConnect,
  type OnEdgesChange,
  type OnNodesChange,
  type Edge,
} from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import { findConnectedComponents } from '@/lib/graph-utils';

export function createStarterNodes(): AppNode[] {
  return [
    {
      id: nanoid(),
      type: 'pad-node',
      position: { x: 0, y: 0 },
      data: {
        title: 'Pad',
        icon: 'Grid3x3',
        state: 'running',
      },
    },
  ];
}

type AppState = {
  graphRevision: number;
  nodes: AppNode[];
  edges: Edge[];
  theme: string;
  cpm: string;
  notes: string;
  pattern: string;
  isPlaying: boolean;
  loadingStatus: string | null;
  error: string | null;
};

type AppActions = {
  setCpm: (cpm: string) => void;
  setNotes: (notes: string) => void;
  setPattern: (pattern: string) => void;
  toggle: () => void;
  ensurePlaying: () => void;
  setLoadingStatus: (status: string | null) => void;
  setError: (error: string | null) => void;
  onNodesChange: OnNodesChange<AppNode>;
  removeNode: (nodeId: string) => void;
  setGroupState: (nodeId: string, state: 'running' | 'paused') => void;
  updateNodeData: (nodeId: string, updates: Record<string, unknown>) => void;
  onConnect: OnConnect;
  setTheme: (theme: string) => void;
  onEdgesChange: OnEdgesChange<Edge>;
};

type AppStore = AppState & AppActions;

export const useAppStore = create<AppStore>()((set, get) => ({
  graphRevision: 0,
  nodes: createStarterNodes(),
  edges: [],
  theme: 'caffeine',
  cpm: '120',
  notes: '',
  pattern: '',
  isPlaying: false,
  loadingStatus: null,
  error: null,
  setCpm: (cpm) => set({ cpm }),
  setNotes: (notes) => set({ notes }),
  setPattern: (pattern) => set({ pattern }),
  toggle: () =>
    set((state) => ({ isPlaying: !state.isPlaying, error: null })),
  ensurePlaying: () =>
    set((state) => (state.isPlaying ? state : { isPlaying: true, error: null })),
  setLoadingStatus: (loadingStatus) => set({ loadingStatus }),
  setError: (error) =>
    set({
      error,
      ...(error ? { isPlaying: false, loadingStatus: null } : {}),
    }),

  onNodesChange: (changes) =>
    set((state) => ({
      nodes: changes.applyTo(state.nodes),
    })),

  removeNode: (nodeId) =>
    set((state) => ({
      nodes: state.nodes.filter((node) => node.id !== nodeId),
      edges: state.edges.filter(
        (edge) => edge.source !== nodeId && edge.target !== nodeId,
      ),
    })),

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
