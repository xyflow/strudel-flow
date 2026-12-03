import { useState } from 'react';
import { Ellipsis, Layers, Trash2, Ungroup, Volume2, VolumeX } from 'lucide-react';
import { NodeResizer, Position } from '@xyflow/react';
import type { WorkflowNodeProps } from '@/components/nodes/types';
import { useAppStore } from '@/store/app-store';
import { BaseHandle } from '@/components/nodes/shared/base-handle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function StackGroupNode({ id, data, selected }: WorkflowNodeProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const updateNodeData = useAppStore((state) => state.updateNodeData);
  const removeNode = useAppStore((state) => state.removeNode);
  const ungroupNode = useAppStore((state) => state.ungroupNode);
  const childCount = useAppStore(
    (state) => state.nodes.filter((node) => node.parentId === id).length,
  );

  const isPaused = data.state === 'paused';
  const title = data.title || 'Stack';

  return (
    <div
      data-muted={isPaused || undefined}
      className={cn(
        'nokey relative h-full w-full min-h-48 min-w-72 rounded-xl border border-dashed border-border/90 dark:border-[var(--patch-border)] bg-card/35 text-card-foreground transition-colors',
        selected && 'border-primary/60 ring-1 ring-primary/20',
        isPaused && 'border-amber-500/70 ring-1 ring-amber-500/25',
      )}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={280}
        minHeight={180}
        lineClassName="!border-primary/60"
        handleClassName="!size-2.5 !rounded-sm !border-primary !bg-card"
      />
      <BaseHandle
        position={Position.Left}
        type="target"
        aria-label="Stack input"
        style={{ top: 22 }}
      />
      <BaseHandle
        position={Position.Right}
        type="source"
        aria-label="Stack output"
        style={{ top: 22 }}
      />

      <header className="flex h-10 items-center gap-2 rounded-t-xl border-b border-border/50 bg-card/75 px-3">
        <Layers className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        {editingTitle ? (
          <input
            aria-label="Stack title"
            autoFocus
            value={title}
            onChange={(event) =>
              updateNodeData(id, { title: event.target.value })
            }
            onBlur={() => setEditingTitle(false)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === 'Escape') {
                setEditingTitle(false);
              }
            }}
            className="nodrag nopan h-6 flex-1 rounded border border-border bg-background px-1.5 font-mono text-[11px] font-semibold tracking-[.14em] uppercase outline-none"
          />
        ) : (
          <button
            type="button"
            onDoubleClick={() => setEditingTitle(true)}
            title="Double-click to rename"
            className="nodrag flex-1 truncate text-left text-[11px] font-semibold tracking-[.16em] uppercase text-foreground"
          >
            {title}
          </button>
        )}

        <span className="font-mono text-[10px] text-muted-foreground">
          {childCount}
        </span>

        <Button
          variant="ghost"
          aria-label={isPaused ? 'Unmute stack' : 'Mute stack'}
          onClick={() =>
            updateNodeData(id, { state: isPaused ? 'running' : 'paused' })
          }
          className={cn(
            'nodrag size-6 rounded-md p-1 text-muted-foreground',
            isPaused && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
          )}
        >
          {isPaused ? (
            <VolumeX className="size-3.5" />
          ) : (
            <Volume2 className="size-3.5" />
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              aria-label="Stack options"
              className="nodrag size-6 rounded-md p-1 text-muted-foreground"
            >
              <Ellipsis className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-md">
            <DropdownMenuItem onSelect={() => setEditingTitle(true)}>
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ungroupNode(id)}>
              <Ungroup />
              Ungroup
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
      </header>
    </div>
  );
}
