import { useCallback, useMemo } from 'react';
import { NodeContextMenu } from './node-context-menu';
import { ReactFlow, type OnNodeDrag } from '@xyflow/react';
import { useShallow } from 'zustand/react/shallow';

import { nodeTypes, type AppNode } from '@/components/nodes/registry';
import deleteEdge from '@/components/edges/delete-edge';
import { useAppStore } from '@/store/app-store';
import { EditorToolbar } from './toolbar';
import { HydraBackground } from './hydra-background';
import { useUrlState } from '@/hooks/use-url-state';
import { useWorkflowRunner } from '@/hooks/use-workflow-runner';
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';
import { useNodeClipboard } from '@/hooks/use-node-clipboard';
import { useThemeCss } from '@/hooks/use-theme-css';
import { fitViewOptions } from './fit-view-options';
import { compileHydraGraph } from '@/lib/hydra-compiler';
import {
  getAbsolutePosition,
  getNodeDimensions,
  NON_AUDIO_NODE_TYPES,
} from '@/lib/graph-utils';

const edgeTypes = { default: deleteEdge };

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
  } = useAppStore(
    useShallow((state) => ({
      nodes: state.nodes,
      edges: state.edges,
      theme: state.theme,
      onNodesChange: state.onNodesChange,
      onEdgesChange: state.onEdgesChange,
      onConnect: state.onConnect,
      reparentNode: state.reparentNode,
    })),
  );
  useThemeCss(theme);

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
            edgeTypes={edgeTypes}
            elevateEdgesOnSelect={false}
            panActivationKeyCode={null}
            minZoom={0.05}
            fitView
            fitViewOptions={fitViewOptions}
            className="relative z-10"
          >
            <EditorToolbar onAddNode={onAddNode} />
          </ReactFlow>
        </div>
      )}
    </NodeContextMenu>
  );
}
