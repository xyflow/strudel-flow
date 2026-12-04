import { nanoid } from 'nanoid';
import type { Edge } from '@xyflow/react';
import { useAppStore } from '@/store/app-store';
import { nodeTypes, type AppNode } from '@/components/nodes/registry';
import { createDefaultGrid } from '@/components/nodes/instruments/pad/pad';
import { DEFAULTS as SCALE_DEFAULTS } from '@/components/nodes/instruments/scale/scale';
import { sortNodesParentsFirst } from './graph-utils';
import type { ProjectState } from './project-state';

type LegacyDrumRow = {
  instrument?: string;
  pattern?: boolean[];
  modifiers?: Record<number, { type: 'off' } | { type: 'modifier'; value: string }>;
};

function migrateLegacyPatch(
  rawNodes: ProjectState['nodes'],
  rawEdges: Edge[],
): { nodes: AppNode[]; edges: Edge[] } {
  const nodes: AppNode[] = [];
  let edges: Edge[] = rawEdges.map((edge) => ({ ...edge }));

  for (const raw of rawNodes) {
    if (raw.type === 'drum-sounds-node') {
      nodes.push({
        ...(raw as AppNode),
        type: 'synth-select-node',
        data: {
          ...raw.data,
          title: 'Sound',
        },
      });
      continue;
    }

    const legacyRows = Array.isArray(raw.data?.rows)
      ? (raw.data.rows as LegacyDrumRow[])
      : null;
    if (raw.type === 'beat-machine-node' || (raw.type === 'pad-node' && legacyRows)) {
      const rows = legacyRows ?? [];
      const activeRows = rows.filter((row) =>
        Array.isArray(row.pattern) && row.pattern.some(Boolean),
      );
      const rowsToMigrate = activeRows.length > 0 ? activeRows : rows.slice(0, 1);
      const modifiersEnabled = Boolean(raw.data?.modifiersEnabled);
      const outgoing = edges.filter((edge) => edge.source === raw.id);
      edges = edges.filter((edge) => edge.source !== raw.id);

      rowsToMigrate.forEach((row, idx) => {
        const pattern = Array.isArray(row.pattern) ? row.pattern : [];
        const steps = Math.max(1, Math.min(16, pattern.length || 8));
        const grid = createDefaultGrid();
        for (let stepIdx = 0; stepIdx < steps; stepIdx++) {
          grid[stepIdx][0] = Boolean(pattern[stepIdx]);
        }
        const padId = idx === 0 ? raw.id : nanoid();
        const soundId = nanoid();
        const yOffset = idx * 420;

        nodes.push({
          ...(raw as AppNode),
          id: padId,
          type: 'pad-node',
          position: { x: raw.position.x, y: raw.position.y + yOffset },
          data: {
            title: 'Pad',
            icon: 'Grid3x3',
            state: (raw.data?.state as 'running' | 'paused') ?? 'running',
            steps,
            grid,
            ...(modifiersEnabled && row.modifiers
              ? { columnModifiers: row.modifiers }
              : {}),
          },
        });

        nodes.push({
          id: soundId,
          type: 'synth-select-node',
          position: { x: raw.position.x + 480, y: raw.position.y + yOffset },
          ...(raw.parentId ? { parentId: raw.parentId } : {}),
          ...(raw.extent ? { extent: raw.extent } : {}),
          data: {
            title: 'Sound',
            icon: 'CheckCheck',
            state: (raw.data?.state as 'running' | 'paused') ?? 'running',
            sound: row.instrument || 'bd',
          },
        });

        edges.push({
          id: nanoid(),
          source: padId,
          target: soundId,
          type: 'default',
        });

        for (const edge of outgoing) {
          edges.push({
            ...edge,
            id: idx === 0 ? edge.id : nanoid(),
            source: soundId,
          });
        }
      });
      continue;
    }

    if (
      raw.type === 'pad-node' &&
      raw.data &&
      ('selectedKey' in raw.data ||
        'selectedScaleType' in raw.data ||
        'octave' in raw.data)
    ) {
      const {
        selectedKey,
        selectedScaleType,
        octave,
        cycleRate: _cycleRate,
        padKind: _padKind,
        rows: _rows,
        modifiersEnabled: _modifiersEnabled,
        ...restData
      } = raw.data as Record<string, unknown>;
      void _cycleRate;
      void _padKind;
      void _rows;
      void _modifiersEnabled;

      const scaleId = nanoid();
      nodes.push({
        ...(raw as AppNode),
        data: restData as AppNode['data'],
      });
      nodes.push({
        id: scaleId,
        type: 'scale-node',
        position: { x: raw.position.x + 480, y: raw.position.y },
        ...(raw.parentId ? { parentId: raw.parentId } : {}),
        ...(raw.extent ? { extent: raw.extent } : {}),
        data: {
          title: 'Scale',
          icon: 'Music',
          state: (raw.data?.state as 'running' | 'paused') ?? 'running',
          selectedKey:
            typeof selectedKey === 'string'
              ? selectedKey
              : SCALE_DEFAULTS.selectedKey,
          selectedScaleType:
            typeof selectedScaleType === 'string'
              ? selectedScaleType
              : SCALE_DEFAULTS.selectedScaleType,
          octave:
            typeof octave === 'number' ? octave : SCALE_DEFAULTS.octave,
        },
      });

      const outgoing = edges.filter((edge) => edge.source === raw.id);
      edges = edges.filter((edge) => edge.source !== raw.id);
      edges.push({
        id: nanoid(),
        source: raw.id,
        target: scaleId,
        type: 'default',
      });
      for (const edge of outgoing) {
        edges.push({ ...edge, source: scaleId });
      }
      continue;
    }

    nodes.push(raw as AppNode);
  }

  return { nodes, edges };
}

export function capturePatch(): ProjectState {
  const {
    name,
    author,
    description,
    nodes,
    edges,
    theme,
    cpm,
    bpc,
  } = useAppStore.getState();
  return {
    name: name.trim() || 'Untitled patch',
    author: author.trim(),
    description: description.trim(),
    nodes: nodes.map(
      ({ id, type, position, data, parentId, extent, style, width, height }) => ({
        id,
        type,
        position,
        data,
        ...(parentId ? { parentId } : {}),
        ...(extent ? { extent } : {}),
        ...(style ? { style } : {}),
        ...(width !== undefined ? { width } : {}),
        ...(height !== undefined ? { height } : {}),
      }),
    ),
    edges: edges.map(
      ({ id, source, target, sourceHandle, targetHandle, type }) => ({
        id,
        source,
        target,
        sourceHandle,
        targetHandle,
        type,
      }),
    ),
    theme,
    cpm,
    bpc,
  };
}

export function applyPatch(state: ProjectState): boolean {
  const { nodes: migratedNodes, edges: migratedEdges } = migrateLegacyPatch(
    state.nodes,
    state.edges,
  );
  if (
    migratedNodes.some(
      (node) =>
        !Object.prototype.hasOwnProperty.call(nodeTypes, node.type ?? ''),
    )
  )
    return false;
  useAppStore.setState({
    graphRevision: useAppStore.getState().graphRevision + 1,
    name: state.name ?? 'Untitled patch',
    author: state.author ?? '',
    description: state.description ?? '',
    nodes: sortNodesParentsFirst(migratedNodes),
    edges: migratedEdges,
    theme: state.theme,
    cpm: state.cpm,
    bpc: state.bpc ?? '4',
    isPlaying: false,
    error: null,
  });
  return true;
}
