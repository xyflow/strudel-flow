import type { Edge, Node } from '@xyflow/react';
import { createStarterNodes, useAppStore } from '@/store/app-store';
import { nodeTypes, type AppNode } from '@/components/nodes/nodes';
import { appPath } from './routes';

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

const SOUND_LABELS: Record<string, string> = {
  bd: 'kick',
  sbd: 'kick',
  sd: 'snare',
  hh: 'hi-hat',
  oh: 'open hat',
  cp: 'clap',
  cr: 'crash',
  rd: 'ride',
  rim: 'rimshot',
  cb: 'cowbell',
  sawtooth: 'saw',
  triangle: 'triangle',
  sqr: 'square',
};

function humanizeSoundToken(raw: string): string | null {
  const base = raw
    .trim()
    .replace(/:\d+$/, '')
    .replace(/[*!/@].*$/, '')
    .toLowerCase();
  if (!base || base === '~' || base === '-' || base === '_' || /^\d+$/.test(base)) {
    return null;
  }
  if (SOUND_LABELS[base]) return SOUND_LABELS[base];
  if (base.startsWith('gm_')) {
    return base
      .slice(3)
      .replace(/_\d+$/, '')
      .replace(/_/g, ' ')
      .replace(/\s+(?:nylon|steel)$/, '')
      .trim();
  }
  return base.replace(/_/g, ' ');
}

function extractSoundsFromPattern(raw: string): string[] {
  const tokens = raw.replace(/[[\]<>,()]/g, ' ').split(/\s+/);
  const out: string[] = [];
  for (const tok of tokens) {
    const label = humanizeSoundToken(tok);
    if (label && !out.includes(label)) out.push(label);
    if (out.length >= 2) break;
  }
  return out;
}

export function summarizePatch(state: ProjectState): string {
  if (typeof state.notes === 'string' && state.notes.trim()) {
    const lines = state.notes
      .split(/\r?\n/)
      .map((l) => l.replace(/^\/\/\s?/, '').trim())
      .filter(Boolean);
    const titleMatch = /(?:^|\n)\s*(?:\/\/\s*)?@title\s+(.+)/i.exec(state.notes);
    const byMatch = /(?:^|\n)\s*(?:\/\/\s*)?(?:@(?:by|author)|by)\s+(.+)/i.exec(
      state.notes,
    );
    const title = titleMatch?.[1]?.trim() || lines[0];
    const by = byMatch?.[1]?.trim();
    if (title) {
      return by && by !== title
        ? `${title} — ${by} · ${state.cpm} BPM`
        : `${title} · ${state.cpm} BPM`;
    }
  }

  const sounds: string[] = [];
  const chords: string[] = [];
  let scaleLabel = '';
  let hasPad = false;
  let hasHydra = false;

  for (const node of state.nodes) {
    const data = node.data as Record<string, unknown>;
    if (node.type?.startsWith('hydra-')) {
      hasHydra = true;
      continue;
    }
    if (node.type === 'pad-node') {
      hasPad = true;
    }
    if (node.type === 'synth-select-node' && typeof data.sound === 'string') {
      for (const s of extractSoundsFromPattern(data.sound)) {
        if (!sounds.includes(s)) sounds.push(s);
      }
    }
    if (node.type === 'samples-node' && typeof data.selected === 'string') {
      const s = humanizeSoundToken(data.selected);
      if (s && !sounds.includes(s)) sounds.push(s);
    }
    if (node.type === 'chord-node' && Array.isArray(data.chords)) {
      for (const chord of data.chords) {
        if (typeof chord === 'string' && chord.trim() && !chords.includes(chord.trim())) {
          chords.push(chord.trim());
        }
      }
    }
    if (
      !scaleLabel &&
      node.type === 'scale-node' &&
      typeof data.selectedKey === 'string' &&
      typeof data.selectedScaleType === 'string'
    ) {
      scaleLabel = `${data.selectedKey} ${data.selectedScaleType.replace(/:/g, ' ')}`;
    }
  }

  const parts: string[] = [];
  const topSounds = sounds.slice(0, 3);
  if (topSounds.length === 2) {
    parts.push(`${topSounds[0]} & ${topSounds[1]}`);
  } else if (topSounds.length > 0) {
    parts.push(topSounds.join(', '));
  } else if (hasPad) {
    parts.push('pad');
  }

  if (chords.length > 0) {
    parts.push(chords.slice(0, 4).join('–'));
  } else if (scaleLabel) {
    parts.push(scaleLabel);
  }

  if (hasHydra) {
    parts.push('visuals');
  }

  parts.push(`${state.cpm} BPM`);
  return parts.join(' · ');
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
  const res = await fetch(appPath('/api/flows'), {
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
  const res = await fetch(appPath(`/api/flows${query ? `?${query}` : ''}`));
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
  const res = await fetch(appPath(`/api/flows?id=${id}`));
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
  } & Partial<KeptFlowDetail>;
  if (!res.ok || !payload.state) {
    throw new Error(payload.error || `Flow #${id} could not be found.`);
  }
  return payload as KeptFlowDetail;
}
