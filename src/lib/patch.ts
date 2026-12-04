import { nanoid } from 'nanoid';
import type { Edge, Node } from '@xyflow/react';
import { useAppStore } from '@/store/app-store';
import { nodeTypes, type AppNode } from '@/components/nodes/nodes';
import { createDefaultGrid } from '@/components/nodes/instruments/pad/pad';
import { DEFAULTS as SCALE_DEFAULTS } from '@/components/nodes/effects/scale/scale';

const DRAFT_KEY = 'strudel-flow:draft';
const KEPT_IDS_KEY = 'strudel-flow:kept';
const EDIT_TOKENS_KEY = 'strudel-flow:edit-tokens';

export interface ProjectState {
  name?: string;
  author?: string;
  description?: string;
  nodes: Node[];
  edges: Edge[];
  theme: string;
  cpm: string;
  bpc?: string;
}

export interface KeptFlowItem {
  id: number;
  created_at: string;
  name: string;
  summary: string;
  thumb_url: string;
}

export interface KeptFlowDetail extends KeptFlowItem {
  state: ProjectState;
}

export function validateState(value: unknown): ProjectState | null {
  if (!value || typeof value !== 'object') return null;
  const state = value as ProjectState;
  if (
    !Array.isArray(state.nodes) ||
    !Array.isArray(state.edges) ||
    typeof state.theme !== 'string' ||
    !Number.isFinite(Number(state.cpm)) ||
    Number(state.cpm) <= 0 ||
    (state.bpc !== undefined &&
      (!Number.isFinite(Number(state.bpc)) || Number(state.bpc) <= 0))
  )
    return null;
  const ids = new Set<string>();
  for (const node of state.nodes) {
    if (
      !node ||
      typeof node.id !== 'string' ||
      ids.has(node.id) ||
      typeof node.type !== 'string' ||
      !node.data ||
      typeof node.data !== 'object' ||
      !node.position ||
      !Number.isFinite(node.position.x) ||
      !Number.isFinite(node.position.y)
    )
      return null;
    ids.add(node.id);
  }
  if (
    state.edges.some(
      (edge) =>
        !edge ||
        typeof edge.id !== 'string' ||
        !ids.has(edge.source) ||
        !ids.has(edge.target),
    )
  )
    return null;
  return { ...state, cpm: String(state.cpm), bpc: String(state.bpc ?? '4') };
}

type LegacyDrumRow = {
  instrument?: string;
  pattern?: boolean[];
  modifiers?: Record<
    number,
    { type: 'off' } | { type: 'modifier'; value: string }
  >;
};

function migrateLegacyPatch(
  rawNodes: ProjectState['nodes'],
  rawEdges: Edge[],
): { nodes: AppNode[]; edges: Edge[] } {
  const byId = new Map(rawNodes.map((n) => [n.id, n]));
  const absPos = (node: ProjectState['nodes'][number]) => {
    let x = node.position.x;
    let y = node.position.y;
    let parentId = node.parentId;
    const seen = new Set<string>([node.id]);
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = byId.get(parentId);
      if (!parent) break;
      x += parent.position.x;
      y += parent.position.y;
      parentId = parent.parentId;
    }
    return { x, y };
  };

  const removedGroups = new Set(
    rawNodes.filter((n) => n.type === 'stack-group-node').map((n) => n.id),
  );
  const nodes: AppNode[] = [];
  let edges: Edge[] = rawEdges
    .filter((edge) => !removedGroups.has(edge.source) && !removedGroups.has(edge.target))
    .map((edge) => ({ ...edge }));

  for (const original of rawNodes) {
    if (original.type === 'stack-group-node') continue;
    const raw: ProjectState['nodes'][number] = original.parentId
      ? {
          ...original,
          position: absPos(original),
          parentId: undefined,
          extent: undefined,
        }
      : original;
    if (raw.type === 'drum-sounds-node') {
      nodes.push({
        ...(raw as AppNode),
        type: 'synth-select-node',
        data: { ...raw.data, title: 'Sound' },
      });
      continue;
    }

    if (raw.type === 'reverb-node') {
      nodes.push({ ...(raw as AppNode), type: 'room-node' });
      continue;
    }

    if (raw.type === 'gain-node') {
      nodes.push({ ...(raw as AppNode), type: 'level-node' });
      continue;
    }

    const legacyRows = Array.isArray(raw.data?.rows)
      ? (raw.data.rows as LegacyDrumRow[])
      : null;
    if (
      raw.type === 'beat-machine-node' ||
      (raw.type === 'pad-node' && legacyRows)
    ) {
      const rows = legacyRows ?? [];
      const activeRows = rows.filter(
        (row) => Array.isArray(row.pattern) && row.pattern.some(Boolean),
      );
      const rowsToMigrate =
        activeRows.length > 0 ? activeRows : rows.slice(0, 1);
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
    nodes: migratedNodes,
    edges: migratedEdges,
    theme: state.theme,
    cpm: state.cpm,
    bpc: state.bpc ?? '4',
    isPlaying: false,
    error: null,
  });
  return true;
}

export function resetCanvas(): void {
  useAppStore.setState({
    graphRevision: useAppStore.getState().graphRevision + 1,
    name: 'Untitled patch',
    author: '',
    description: '',
    nodes: [],
    edges: [],
    isPlaying: false,
    error: null,
  });
  clearDraft();
}

export function summarizePatch(state: ProjectState): string {
  const tokens: string[] = [];
  const seen = new Set<string>();
  for (const node of state.nodes) {
    const data = node.data as Record<string, unknown>;
    const label =
      node.type === 'synth-select-node' && typeof data.sound === 'string' && data.sound.trim()
        ? data.sound.trim()
        : typeof data.title === 'string' && data.title.trim()
          ? data.title.trim()
          : node.type ?? '';
    if (label && !seen.has(label)) {
      seen.add(label);
      tokens.push(label);
    }
    if (tokens.length >= 6) break;
  }
  const list = tokens.join(', ');
  return list ? `${list} · ${state.cpm} BPM` : `${state.cpm} BPM`;
}

export function loadDraft(): ProjectState | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return validateState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveDraft(state: ProjectState): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/storage errors
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getKeptIds(): number[] {
  try {
    const raw = window.localStorage.getItem(KEPT_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is number => Number.isInteger(id) && id > 0);
  } catch {
    return [];
  }
}

export function addKeptId(id: number): void {
  try {
    const existing = getKeptIds().filter((item) => item !== id);
    window.localStorage.setItem(
      KEPT_IDS_KEY,
      JSON.stringify([id, ...existing].slice(0, 200)),
    );
  } catch {
    // Ignore storage errors
  }
}

export function getEditToken(id: number): string | null {
  try {
    const raw = window.localStorage.getItem(EDIT_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[String(id)] === 'string' ? map[String(id)] : null;
  } catch {
    return null;
  }
}

function saveEditToken(id: number, token: string): void {
  try {
    const raw = window.localStorage.getItem(EDIT_TOKENS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[String(id)] = token;
    window.localStorage.setItem(EDIT_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export async function keepFlow(
  state: ProjectState,
  thumbnail: string,
): Promise<KeptFlowItem> {
  const res = await fetch('/api/flows', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      state,
      summary: summarizePatch(state),
      thumbnail,
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    edit_token?: string;
  } & Partial<KeptFlowItem>;
  if (!res.ok || typeof payload.id !== 'number') {
    throw new Error(payload.error || 'Could not save flow.');
  }
  addKeptId(payload.id);
  if (payload.edit_token) {
    saveEditToken(payload.id, payload.edit_token);
  }
  return payload as KeptFlowItem;
}

export async function renameFlow(id: number, name: string): Promise<string> {
  const editToken = getEditToken(id);
  if (!editToken) {
    throw new Error('Only the creator can rename this flow.');
  }
  const res = await fetch(`/api/flows/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), editToken }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    name?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Could not rename flow.');
  }
  return payload.name ?? '';
}

export async function fetchFlows(options: {
  before?: number | null;
  ids?: number[];
  limit?: number;
} = {}): Promise<{
  items: KeptFlowItem[];
  total: number;
  nextBefore: number | null;
}> {
  const params = new URLSearchParams();
  if (options.limit) params.set('limit', String(options.limit));
  if (options.ids) {
    params.set('ids', options.ids.join(','));
  } else if (options.before) {
    params.set('before', String(options.before));
  }
  const query = params.toString();
  const res = await fetch(`/api/flows${query ? `?${query}` : ''}`);
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    items?: KeptFlowItem[];
    total?: number;
    nextBefore?: number | null;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Could not load flows.');
  }
  return {
    items: payload.items ?? [],
    total: payload.total ?? 0,
    nextBefore: payload.nextBefore ?? null,
  };
}

export async function fetchFlow(id: number): Promise<KeptFlowDetail> {
  const res = await fetch(`/api/flows/${id}`);
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
  } & Partial<KeptFlowDetail>;
  if (!res.ok || !payload.state) {
    throw new Error(payload.error || `Flow #${id} could not be found.`);
  }
  return payload as KeptFlowDetail;
}
