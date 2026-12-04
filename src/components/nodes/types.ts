import type { Node, NodeProps } from '@xyflow/react';
import type { ReactNode } from 'react';
import type { iconMapping } from '@/data/icon-mapping';

export type NodeCategory =
  | 'Instruments'
  | 'Synths'
  | 'Audio Effects'
  | 'Visuals';

export type WorkflowNodeData = {
  title?: string;
  label?: string;
  icon?: keyof typeof iconMapping;
  state?: 'running' | 'paused' | 'stopped';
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
  icon: keyof typeof iconMapping;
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
