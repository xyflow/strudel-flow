import { useMemo } from 'react';
import { ReactFlow } from '@xyflow/react';
import { useShallow } from 'zustand/react/shallow';

import { NodeContextMenu } from './node-context-menu';
import { ConnectionLine } from './connection-line';
import { nodeTypes } from '@/components/nodes/nodes';
import { useAppStore } from '@/store/app-store';
import { EditorToolbar } from './toolbar';
import { HydraBackground } from './hydra-background';
import { useDraftState } from '@/hooks/use-draft-state';
import { useWorkflowRunner } from '@/hooks/use-workflow-runner';
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';
import { useNodeClipboard } from '@/hooks/use-node-clipboard';
import { fitViewOptions } from './fit-view-options';
import { compileHydraGraph } from '@/lib/hydra/compiler';

export default function Editor({
  flowId = null,
  onNavigate,
}: {
  flowId?: number | null;
  onNavigate: (path: string) => void;
}) {
  useDraftState(flowId);
  useWorkflowRunner();
  useKeyboardShortcuts();
  const clipboard = useNodeClipboard();

  const { nodes, edges, onNodesChange, onEdgesChange, onConnect } = useAppStore(
    useShallow((state) => ({
      nodes: state.nodes,
      edges: state.edges,
      onNodesChange: state.onNodesChange,
      onEdgesChange: state.onEdgesChange,
      onConnect: state.onConnect,
    })),
  );

  const hasActiveHydra = useMemo(
    () => compileHydraGraph(nodes, edges).active,
    [nodes, edges],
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
            connectionLineComponent={ConnectionLine}
            nodeTypes={nodeTypes}
            elevateEdgesOnSelect={false}
            panActivationKeyCode={null}
            minZoom={0.05}
            fitView
            fitViewOptions={fitViewOptions}
            className="relative z-10"
          >
            <EditorToolbar
              flowId={flowId}
              onNavigate={onNavigate}
              onAddNode={onAddNode}
            />
          </ReactFlow>
        </div>
      )}
    </NodeContextMenu>
  );
}
