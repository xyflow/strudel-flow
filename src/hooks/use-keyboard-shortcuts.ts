import { useEffect, useRef } from 'react';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import { useAppStore } from '@/store/app-store';

type Snapshot = { nodes: AppNode[]; edges: Edge[]; notes: string };

const HISTORY_LIMIT = 100;

function snapshotKey({ nodes, edges, notes }: Snapshot) {
  return JSON.stringify({
    notes,
    nodes: nodes.map((node) => {
      const copy = { ...node };
      delete copy.selected;
      delete copy.measured;
      delete copy.dragging;
      delete copy.resizing;
      return copy;
    }),
    edges: edges.map((edge) => {
      const copy = { ...edge };
      delete copy.selected;
      return copy;
    }),
  });
}

export function useKeyboardShortcuts() {
  const restoring = useRef(false);
  const interacting = useRef(false);

  useEffect(() => {
    const initial = useAppStore.getState();
    let current: Snapshot = structuredClone({
      nodes: initial.nodes,
      edges: initial.edges,
      notes: initial.notes,
    });
    let key = snapshotKey(current);
    let past: Snapshot[] = [];
    let future: Snapshot[] = [];
    let lastGroup: object | undefined;
    let gesture: object | undefined;
    let batch: object | undefined;

    const reset = (next: Snapshot) => {
      current = structuredClone(next);
      key = snapshotKey(next);
      past = [];
      future = [];
      lastGroup = undefined;
    };

    const restore = (dir: 'undo' | 'redo') => {
      if (interacting.current) return;
      const target = dir === 'undo' ? past.pop() : future.pop();
      if (!target) return;
      (dir === 'undo' ? future : past).push(current);
      current = target;
      key = snapshotKey(current);
      lastGroup = undefined;
      restoring.current = true;
      try {
        const copy = structuredClone(current);
        useAppStore.setState({
          nodes: copy.nodes.map((node) => ({
            ...node,
            dragging: false,
            resizing: false,
          })),
          edges: copy.edges,
          notes: copy.notes,
        });
      } finally {
        restoring.current = false;
      }
    };

    const onPointerStart = () => {
      gesture = {};
      interacting.current = true;
    };
    const onPointerEnd = () => {
      queueMicrotask(() => {
        gesture = undefined;
        interacting.current = false;
      });
    };

    const unsubscribe = useAppStore.subscribe((state, previous) => {
      if (restoring.current) return;
      const next: Snapshot = {
        nodes: state.nodes,
        edges: state.edges,
        notes: state.notes,
      };
      if (state.graphRevision !== previous.graphRevision) {
        reset(next);
        return;
      }
      if (
        state.nodes === previous.nodes &&
        state.edges === previous.edges &&
        state.notes === previous.notes
      )
        return;
      if (!batch) {
        batch = {};
        queueMicrotask(() => {
          batch = undefined;
        });
      }
      const group = gesture ?? batch;
      const nextKey = snapshotKey(next);
      if (nextKey !== key) {
        if (!group || group !== lastGroup) {
          past = [...past.slice(-(HISTORY_LIMIT - 1)), current];
        }
        future = [];
        lastGroup = group;
      }
      current = structuredClone(next);
      key = nextKey;
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"]',
        )
      )
        return;

      if ((event.metaKey || event.ctrlKey) && !event.altKey) {
        if (event.key.toLowerCase() === 'z') {
          event.preventDefault();
          restore(event.shiftKey ? 'redo' : 'undo');
        }
        return;
      }

      if (
        event.code !== 'Space' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      if (
        target instanceof Element &&
        target.closest(
          'button, a, [role="button"], [role="slider"], [role="menuitem"]',
        )
      )
        return;
      event.preventDefault();
      useAppStore.getState().toggle();
    };

    window.addEventListener('pointerdown', onPointerStart, true);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('blur', onPointerEnd);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', onPointerStart, true);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('blur', onPointerEnd);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
