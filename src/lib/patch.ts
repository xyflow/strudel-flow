import type { Edge, Node } from '@xyflow/react';
import { createStarterNodes, useAppStore } from '@/store/app-store';
import { nodeTypes, type AppNode } from '@/components/nodes/nodes';

const DRAFT_KEY = 'strudel-flow:draft';
const KEPT_IDS_KEY = 'strudel-flow:kept';

export interface ProjectState {
  nodes: Node[];
  edges: Edge[];
  theme: string;
  cpm: string;
  notes?: string;
}

export interface KeptFlowItem {
  id: number;
  created_at: string;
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
    Number(state.cpm) <= 0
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
  return {
    nodes: state.nodes,
    edges: state.edges,
    theme: state.theme,
    cpm: String(state.cpm),
    ...(typeof state.notes === 'string' && state.notes.trim()
      ? { notes: state.notes }
      : {}),
  };
}

export function capturePatch(): ProjectState {
  const { nodes, edges, theme, cpm, notes } = useAppStore.getState();
  return {
    nodes: nodes.map(({ id, type, position, data, style, width, height }) => ({
      id,
      type,
      position,
      data,
      ...(style ? { style } : {}),
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
    })),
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
    ...(notes.trim() ? { notes } : {}),
  };
}

export function applyPatch(state: ProjectState): boolean {
  const supportedNodes = state.nodes.filter((node) =>
    Object.prototype.hasOwnProperty.call(nodeTypes, node.type ?? ''),
  ) as AppNode[];
  const validIds = new Set(supportedNodes.map((node) => node.id));
  const supportedEdges = state.edges.filter(
    (edge) => validIds.has(edge.source) && validIds.has(edge.target),
  );
  useAppStore.setState({
    graphRevision: useAppStore.getState().graphRevision + 1,
    nodes: supportedNodes,
    edges: supportedEdges,
    theme: state.theme,
    cpm: state.cpm,
    notes: typeof state.notes === 'string' ? state.notes : '',
    isPlaying: false,
    error: null,
  });
  return true;
}

export function resetCanvas(): void {
  useAppStore.setState({
    graphRevision: useAppStore.getState().graphRevision + 1,
    nodes: createStarterNodes(),
    edges: [],
    notes: '',
    isPlaying: false,
    error: null,
  });
  clearDraft();
}

export function summarizePatch(state: ProjectState): string {
  if (typeof state.notes === 'string' && state.notes.trim()) {
    const titleMatch = /(?:^|\n)\s*@title\s+(.+)/i.exec(state.notes);
    const byMatch = /(?:^|\n)\s*@(?:by|author)\s+(.+)/i.exec(state.notes);
    if (titleMatch?.[1]?.trim()) {
      const title = titleMatch[1].trim();
      const by = byMatch?.[1]?.trim();
      return by
        ? `${title} — ${by} · ${state.cpm} BPM`
        : `${title} · ${state.cpm} BPM`;
    }
  }
  const tokens: string[] = [];
  const seen = new Set<string>();
  for (const node of state.nodes) {
    const data = node.data as Record<string, unknown>;
    const label =
      node.type === 'synth-select-node' &&
      typeof data.sound === 'string' &&
      data.sound.trim()
        ? data.sound.trim()
        : typeof data.title === 'string' && data.title.trim()
          ? data.title.trim()
          : (node.type ?? '');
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
  } & Partial<KeptFlowItem>;
  if (!res.ok || typeof payload.id !== 'number') {
    throw new Error(payload.error || 'Could not save flow.');
  }
  addKeptId(payload.id);
  return payload as KeptFlowItem;
}

export async function fetchFlows(
  options: {
    before?: number | null;
    ids?: number[];
    limit?: number;
  } = {},
): Promise<{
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
  const res = await fetch(`/api/flows?id=${id}`);
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
  } & Partial<KeptFlowDetail>;
  if (!res.ok || !payload.state) {
    throw new Error(payload.error || `Flow #${id} could not be found.`);
  }
  return payload as KeptFlowDetail;
}
