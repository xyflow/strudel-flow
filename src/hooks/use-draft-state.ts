import { useEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  applyPatch,
  capturePatch,
  fetchFlow,
  loadDraft,
  saveDraft,
  validateState,
} from '@/lib/patch';
import { fitViewOptions } from '@/components/editor/fit-view-options';
import { useAppStore } from '@/store/app-store';

let recentlyKeptId: number | null = null;

export function markFlowKept(id: number) {
  recentlyKeptId = id;
}

export function useDraftState(flowId: number | null) {
  const { fitView } = useReactFlow();

  // Load either the requested kept flow (/42) or the local in-progress draft (/)
  useEffect(() => {
    let cancelled = false;

    if (flowId !== null) {
      if (recentlyKeptId === flowId) {
        recentlyKeptId = null;
        return;
      }
      useAppStore.getState().setError(null);
      fetchFlow(flowId)
        .then((flow) => {
          if (cancelled) return;
          const valid = validateState(flow.state);
          if (!valid || !applyPatch(valid)) {
            useAppStore
              .getState()
              .setError(`Flow #${flowId} uses an unsupported module.`);
            return;
          }
          requestAnimationFrame(() => {
            void fitView(fitViewOptions);
          });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          useAppStore
            .getState()
            .setError(
              err instanceof Error
                ? err.message
                : `Could not load flow #${flowId}.`,
            );
        });
      return () => {
        cancelled = true;
      };
    }

    const draft = loadDraft();
    if (draft && draft.nodes.length > 0 && applyPatch(draft)) {
      requestAnimationFrame(() => {
        void fitView(fitViewOptions);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [flowId, fitView]);

  // Continuously save in-progress work to localStorage
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastSerialized = JSON.stringify(capturePatch());

    const save = () => {
      clearTimeout(timer);
      timer = undefined;
      const patch = capturePatch();
      const serialized = JSON.stringify(patch);
      if (serialized === lastSerialized) return;
      saveDraft(patch);
      lastSerialized = serialized;
    };

    const unsubscribe = useAppStore.subscribe((state, previous) => {
      if (
        state.nodes === previous.nodes &&
        state.edges === previous.edges &&
        state.theme === previous.theme &&
        state.cpm === previous.cpm &&
        state.notes === previous.notes
      ) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(save, 200);
    });

    const flush = () => {
      if (timer !== undefined) save();
    };
    const onVisibilityChange = () => {
      if (document.hidden) flush();
    };

    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      flush();
      unsubscribe();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);
}
