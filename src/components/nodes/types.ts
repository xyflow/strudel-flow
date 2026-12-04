import type { Node, NodeProps } from '@xyflow/react';
import type { ComponentType, ReactNode } from 'react';

export type NodeCategory = 'Sounds' | 'Audio Effects' | 'Visuals';
export type NodeIcon = ComponentType<{ className?: string }>;

export type WorkflowNodeData = {
  title?: string;
  state?: 'running' | 'paused';
} & Record<string, unknown>;

export type AppNodeType = string;
export type AppNode = Node<WorkflowNodeData, AppNodeType>;
export type WorkflowNodeProps = NodeProps<AppNode> & { children?: ReactNode };

export type CustomControlsProps<T = Record<string, unknown>> = {
  id: string;
  values: T;
  onChange: (updates: Partial<T>) => void;
  isPlaying: boolean;
  isMuted: boolean;
};

export type NodeDefinition = {
  id: string;
  title: string;
  category: NodeCategory;
  icon: NodeIcon;
  order?: number;
  menuHidden?: boolean;
  defaults: Record<string, unknown>;
  generatePattern: (
    data: Record<string, unknown>,
    input: string,
    scopeId?: string,
  ) => string;
  renderControls?: (
    data: Record<string, unknown>,
    update: (updates: Record<string, unknown>) => void,
    context: { id: string; isPlaying: boolean; isMuted: boolean },
  ) => ReactNode;
};
