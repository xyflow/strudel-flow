import { useCallback, useEffect, useMemo } from 'react';
import { Layers, Ungroup } from 'lucide-react';
import { NodeContextMenu } from './node-context-menu';
import { Panel, ReactFlow, type OnNodeDrag } from '@xyflow/react';
import { useShallow } from 'zustand/react/shallow';

import { nodeTypes, type AppNode } from '@/components/nodes/nodes';
import { useAppStore } from '@/store/app-store';
import { EditorToolbar } from './toolbar';
import { HydraBackground } from './hydra-background';
import { useUrlState } from '@/hooks/use-url-state';
import { useWorkflowRunner } from '@/hooks/use-workflow-runner';
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';
import { useNodeClipboard } from '@/hooks/use-node-clipboard';
import { themeStyles } from '@/data/css/themes';
import { fitViewOptions } from './fit-view-options';
import { compileHydraGraph } from '@/lib/hydra/compiler';
import {
  getAbsolutePosition,
  getNodeDimensions,
  NON_AUDIO_NODE_TYPES,
} from '@/lib/graph-utils';

function isDescendantOf(
  candidateId: string,
  ancestorId: string,
  byId: Map<string, AppNode>,
): boolean {
  let current = byId.get(candidateId);
  const seen = new Set<string>();
  while (current?.parentId && !seen.has(current.id)) {
    seen.add(current.id);
    if (current.parentId === ancestorId) return true;
    current = byId.get(current.parentId);
  }
  return false;
}

export default function Editor() {
  useUrlState();
  useWorkflowRunner();
  useKeyboardShortcuts();
  const clipboard = useNodeClipboard();

  const {
    nodes,
    edges,
    theme,
    onNodesChange,
    onEdgesChange,
    onConnect,
    reparentNode,
    groupSelectedNodes,
    ungroupNode,
  } = useAppStore(
    useShallow((state) => ({
      nodes: state.nodes,
      edges: state.edges,
      theme: state.theme,
      onNodesChange: state.onNodesChange,
      onEdgesChange: state.onEdgesChange,
      onConnect: state.onConnect,
      reparentNode: state.reparentNode,
      groupSelectedNodes: state.groupSelectedNodes,
      ungroupNode: state.ungroupNode,
    })),
  );
  useEffect(() => {
    const style = document.createElement('style');
    style.id = 'theme-css';
    style.textContent = themeStyles[theme] ?? themeStyles.caffeine;
    document.head.appendChild(style);
    return () => style.remove();
  }, [theme]);

  const selectedAudioNodes = useMemo(
    () =>
      nodes.filter(
        (node) => node.selected && !NON_AUDIO_NODE_TYPES.has(node.type),
      ),
    [nodes],
  );
  const selectedStackGroup =
    selectedAudioNodes.length === 1 &&
    selectedAudioNodes[0].type === 'stack-group-node'
      ? selectedAudioNodes[0]
      : null;
  const canGroupIntoStack = selectedAudioNodes.length >= 2;

  const hasActiveHydra = useMemo(
    () => compileHydraGraph(nodes, edges).active,
    [nodes, edges],
  );

  const onNodeDragStop: OnNodeDrag<AppNode> = useCallback(
    (_event, dragged) => {
      if (NON_AUDIO_NODE_TYPES.has(dragged.type)) return;
      const allNodes = useAppStore.getState().nodes;
      const byId = new Map(allNodes.map((n) => [n.id, n]));
      const current = byId.get(dragged.id);
      if (!current) return;

      const abs = getAbsolutePosition(current, byId);
      const dim = getNodeDimensions(current);
      const cx = abs.x + dim.width / 2;
      const cy = abs.y + dim.height / 2;

      // Find the deepest stack-group-node whose bounds contain the dragged node's center
      const candidateGroups = allNodes
        .filter(
          (node) =>
            node.type === 'stack-group-node' &&
            node.id !== current.id &&
            !isDescendantOf(node.id, current.id, byId),
        )
        .map((group) => {
          const gAbs = getAbsolutePosition(group, byId);
          const gDim = getNodeDimensions(group);
          return { group, gAbs, gDim, area: gDim.width * gDim.height };
        })
        .filter(
          ({ gAbs, gDim }) =>
            cx >= gAbs.x &&
            cx <= gAbs.x + gDim.width &&
            cy >= gAbs.y &&
            cy <= gAbs.y + gDim.height,
        )
        .sort((a, b) => a.area - b.area);

      const target = candidateGroups[0];
      if (target) {
        if (current.parentId !== target.group.id) {
          reparentNode(current.id, target.group.id, {
            x: abs.x - target.gAbs.x,
            y: abs.y - target.gAbs.y,
          });
        }
      } else if (current.parentId) {
        reparentNode(current.id, undefined, abs);
      }
    },
    [reparentNode],
  );

  return (
    <NodeContextMenu>
      {(connectionHandlers, onAddNode) => (
        <div
          className="reactflow-wrapper relative"
          data-hydra-active={hasActiveHydra || undefined}
          tabIndex={0}
          aria-label="Patch canvas. Paste Strudel code or right-click empty space to add nodes."
        >
          <HydraBackground />
          {clipboard.error && (
            <div
              role="alert"
              className="absolute left-1/2 top-4 z-50 flex -translate-x-1/2 items-center gap-3 rounded border bg-background p-3 text-sm shadow-lg"
            >
              {clipboard.error}
              <button onClick={clipboard.dismiss} aria-label="Dismiss">
                ×
              </button>
            </div>
          )}
          <ReactFlow
            {...connectionHandlers}
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeDragStop={onNodeDragStop}
            nodeTypes={nodeTypes}
            elevateEdgesOnSelect={false}
            panActivationKeyCode={null}
            minZoom={0.05}
            fitView
            fitViewOptions={fitViewOptions}
            className="relative z-10"
          >
            <EditorToolbar onAddNode={onAddNode} />
            {(canGroupIntoStack || selectedStackGroup) && (
              <Panel
                position="bottom-center"
                className="mb-6! flex items-center gap-1.5 rounded-lg border border-border/80 bg-card/95 p-1.5 shadow-md backdrop-blur-sm"
              >
                {canGroupIntoStack && (
                  <button
                    type="button"
                    onClick={groupSelectedNodes}
                    className="nodrag inline-flex h-8 items-center gap-2 rounded-md bg-primary px-3 font-mono text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    <Layers className="size-3.5" />
                    Group into Stack
                  </button>
                )}
                {selectedStackGroup && (
                  <button
                    type="button"
                    onClick={() => ungroupNode(selectedStackGroup.id)}
                    className="nodrag inline-flex h-8 items-center gap-2 rounded-md border border-border bg-muted/50 px-3 font-mono text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <Ungroup className="size-3.5" />
                    Ungroup
                  </button>
                )}
              </Panel>
            )}
          </ReactFlow>
        </div>
      )}
    </NodeContextMenu>
  );
}
