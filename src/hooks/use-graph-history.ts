import { useCallback, useEffect, useRef } from 'react';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import { useAppStore } from '@/store/app-store';

type GraphSnapshot = { nodes: AppNode[]; edges: Edge[] };

function graphKey(graph: GraphSnapshot) {
  return JSON.stringify({
    nodes: graph.nodes.map((node) => {
      const document = { ...node };
      delete document.selected;
      delete document.measured;
      delete document.dragging;
      delete document.resizing;
      return document;
    }),
    edges: graph.edges.map((edge) => {
      const document = { ...edge };
      delete document.selected;
      return document;
    }),
  });
}

function createGraphHistory(initial: GraphSnapshot, limit = 100) {
  let current = structuredClone(initial);
  let key = graphKey(initial);
  let past: GraphSnapshot[] = [];
  let future: GraphSnapshot[] = [];
  let lastGroup: object | undefined;

  return {
    reset(graph: GraphSnapshot) {
      current = structuredClone(graph);
      key = graphKey(graph);
      past = [];
      future = [];
      lastGroup = undefined;
    },
    record(graph: GraphSnapshot, group?: object) {
      const nextKey = graphKey(graph);
      if (nextKey !== key) {
        if (!group || group !== lastGroup) {
          past = [...past.slice(-(limit - 1)), current];
        }
        future = [];
        lastGroup = group;
      }
      current = structuredClone(graph);
      key = nextKey;
    },
    undo(): GraphSnapshot | undefined {
      const previous = past.pop();
      if (!previous) return;
      future.push(current);
      current = previous;
      key = graphKey(current);
      lastGroup = undefined;
      return structuredClone(current);
    },
    redo(): GraphSnapshot | undefined {
      const next = future.pop();
      if (!next) return;
      past.push(current);
      current = next;
      key = graphKey(current);
      lastGroup = undefined;
      return structuredClone(current);
    },
  };
}

export function useGraphHistory() {
  const history = useRef<ReturnType<typeof createGraphHistory> | null>(null);
  const restoring = useRef(false);
  const interacting = useRef(false);

  useEffect(() => {
    const { nodes, edges } = useAppStore.getState();
    history.current = createGraphHistory({ nodes, edges });
    let gesture: object | undefined;
    let batch: object | undefined;
    const start = () => {
      gesture = {};
      interacting.current = true;
    };
    const end = () => {
      queueMicrotask(() => {
        gesture = undefined;
        interacting.current = false;
      });
    };
    const unsubscribe = useAppStore.subscribe((state, previous) => {
      if (restoring.current) return;
      const graph = { nodes: state.nodes, edges: state.edges };
      if (state.graphRevision !== previous.graphRevision) {
        history.current?.reset(graph);
        return;
      }
      if (state.nodes === previous.nodes && state.edges === previous.edges)
        return;
      if (!batch) {
        batch = {};
        queueMicrotask(() => {
          batch = undefined;
        });
      }
      history.current?.record(graph, gesture ?? batch);
    });
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', start, true);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
    };
  }, []);

  const restore = useCallback((direction: 'undo' | 'redo') => {
    if (interacting.current) return;
    const graph: GraphSnapshot | undefined = history.current?.[direction]();
    if (!graph) return;
    restoring.current = true;
    try {
      useAppStore.setState({
        nodes: graph.nodes.map((node) => ({
          ...node,
          dragging: false,
          resizing: false,
        })),
        edges: graph.edges,
      });
    } finally {
      restoring.current = false;
    }
  }, []);

  return {
    undo: useCallback(() => restore('undo'), [restore]),
    redo: useCallback(() => restore('redo'), [restore]),
  };
}
