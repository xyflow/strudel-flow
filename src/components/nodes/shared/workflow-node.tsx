import { useState } from 'react';
import {
  Code2,
  Ellipsis,
  Power,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Position } from '@xyflow/react';
import {
  nodeDefinitions,
  type AppNodeType,
  type WorkflowNodeData,
} from '@/components/nodes/nodes';
import { BaseNode } from '@/components/nodes/shared/base-node';
import { useAppStore } from '@/store/app-store';
import PatternPopup from '@/components/nodes/shared/pattern-popup';
import { BaseHandle } from '@/components/nodes/shared/base-handle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function WorkflowNode({
  id,
  data,
  type,
  children,
}: {
  id: string;
  data: WorkflowNodeData;
  type: AppNodeType;
  children?: React.ReactNode;
}) {
  const [showCode, setShowCode] = useState(false);
  const removeNode = useAppStore((state) => state.removeNode);
  const setGroupState = useAppStore((state) => state.setGroupState);
  const updateNodeData = useAppStore((state) => state.updateNodeData);
  const isPlaying = useAppStore((state) => state.isPlaying);
  const category = nodeDefinitions[type]?.category;
  const isInstrument = category === 'Instruments';
  const isEffect = category === 'Audio Effects';
  const isPaused = data.state === 'paused';
  const isBypassed = Boolean(data.bypassed);
  const isActive = isPlaying && !isPaused && !isBypassed;

  return (
    <BaseNode
      data-muted={isPaused || undefined}
      data-bypassed={isBypassed || undefined}
      className={cn(
        isPaused && 'border-amber-500/70 ring-1 ring-amber-500/25',
        !isPaused && isBypassed && 'border-dashed border-border/80',
      )}
    >
      {type !== 'hydra-source-node' && (
        <BaseHandle
          position={Position.Left}
          type="target"
          aria-label="Patch input"
          style={{ top: 28 }}
        />
      )}
      {type !== 'hydra-out-node' && (
        <BaseHandle
          position={Position.Right}
          type="source"
          aria-label="Patch output"
          style={{ top: 28 }}
        />
      )}
      {(Array.isArray(data.argumentSlots)
        ? (data.argumentSlots as number[])
        : []
      ).map((argument, index) => (
        <BaseHandle
          key={argument}
          id={`argument:${argument}`}
          position={Position.Left}
          type="target"
          aria-label={
            type === 'hydra-mod-node'
              ? 'Texture input'
              : `Modulation input ${argument + 1}`
          }
          style={{ top: 70 + index * 28 }}
        />
      ))}
      <header className="mb-1 flex h-12 items-center gap-2.5 px-3">
        <span
          aria-hidden="true"
          className={cn(
            'size-2 shrink-0 rounded-full transition-colors',
            isActive
              ? 'bg-primary shadow-[0_0_8px_var(--primary)]'
              : 'bg-muted-foreground/35',
          )}
        />
        <h3 className="flex-1 text-[11px] font-semibold tracking-[.16em] uppercase">
          {data.title}
        </h3>
        <div className="flex items-center gap-1">
          {isInstrument && (
            <Button
              variant="ghost"
              aria-label={isPaused ? 'Unmute instrument' : 'Mute instrument'}
              onClick={() => setGroupState(id, isPaused ? 'running' : 'paused')}
              className={cn(
                'nodrag size-7 rounded-md p-1 text-muted-foreground',
                isPaused &&
                  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              )}
            >
              {isPaused ? (
                <VolumeX className="size-3.5" />
              ) : (
                <Volume2 className="size-3.5" />
              )}
            </Button>
          )}
          {isEffect && (
            <Button
              variant="ghost"
              aria-label={isBypassed ? 'Enable effect' : 'Bypass effect'}
              aria-pressed={isBypassed}
              title={isBypassed ? 'Enable effect' : 'Bypass effect'}
              onClick={() => updateNodeData(id, { bypassed: !isBypassed })}
              className={cn(
                'nodrag size-7 rounded-md p-1 text-muted-foreground',
                isBypassed &&
                  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              )}
            >
              <Power className="size-3.5" />
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                aria-label="Module options"
                className="nodrag size-7 rounded-md p-1 text-muted-foreground"
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-md">
              <DropdownMenuItem onSelect={() => setShowCode(!showCode)}>
                <Code2 />
                {showCode ? 'Hide code' : 'View code'}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => removeNode(id)}
              >
                <Trash2 />
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {isPaused && (
        <div
          role="status"
          className="mx-2 mb-4 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-amber-800 dark:text-amber-200"
        >
          <VolumeX className="size-4 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-xs font-semibold">Muted</p>
            <p className="text-[10px] opacity-80">This group is silent</p>
          </div>
          <button
            aria-label={`Unmute ${data.title} group`}
            onClick={() => setGroupState(id, 'running')}
            className="nodrag rounded-md border border-amber-600/30 bg-background/70 px-2 py-1.5 text-xs font-semibold hover:bg-background"
          >
            Unmute
          </button>
        </div>
      )}
      <div className={cn(isBypassed && 'opacity-45 transition-opacity')}>
        {children}
      </div>
      {showCode && <PatternPopup id={id} />}
    </BaseNode>
  );
}
export default WorkflowNode;
