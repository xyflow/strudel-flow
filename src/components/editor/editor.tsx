import { useMemo } from 'react';
import { ReactFlow } from '@xyflow/react';
import { Loader2 } from 'lucide-react';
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
  const { isLoadingFlow } = useDraftState(flowId);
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

  const visibleNodes = isLoadingFlow ? [] : nodes;
  const visibleEdges = isLoadingFlow ? [] : edges;

  const hasActiveHydra = useMemo(
    () => !isLoadingFlow && compileHydraGraph(nodes, edges).active,
    [isLoadingFlow, nodes, edges],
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
          {!isLoadingFlow && <HydraBackground />}
          {isLoadingFlow && (
            <div
              role="status"
              className="pointer-events-none absolute inset-0 z-20 grid place-items-center"
            >
              <div className="flex items-center gap-2 rounded-md border border-border/70 bg-card/95 px-3 py-2 font-mono text-xs text-muted-foreground shadow-sm">
                <Loader2 className="size-3.5 animate-spin text-primary" />
                <span>Loading No. {flowId?.toLocaleString()}…</span>
              </div>
            </div>
          )}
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
            nodes={visibleNodes}
            edges={visibleEdges}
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
