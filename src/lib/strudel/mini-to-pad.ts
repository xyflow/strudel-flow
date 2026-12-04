import {
  createDefaultGrid,
  type PadData,
  type PadMode,
} from '@/components/nodes/instruments/pad/pad';
import type { CellState } from '@/components/nodes/instruments/pad/modifiers';
import type { ScaleData } from '@/components/nodes/effects/scale/scale';
import {
  parseMiniNotation,
  serializeMiniNotation,
  type MiniNode,
} from './mini-notation';

const NOTE_BASE: Record<string, number> = {
  c: 0,
  d: 2,
  e: 4,
  f: 5,
  g: 7,
  a: 9,
  b: 11,
};

const KEY_SEMITONES: { key: string; pc: number }[] = [
  { key: 'C', pc: 0 },
  { key: 'C#', pc: 1 },
  { key: 'D', pc: 2 },
  { key: 'D#', pc: 3 },
  { key: 'E', pc: 4 },
  { key: 'F', pc: 5 },
  { key: 'F#', pc: 6 },
  { key: 'G', pc: 7 },
  { key: 'G#', pc: 8 },
  { key: 'A', pc: 9 },
  { key: 'A#', pc: 10 },
  { key: 'B', pc: 11 },
];

// Ordered by musical commonness so natural keys win ties
const SCALE_INTERVALS: { scaleType: string; intervals: number[] }[] = [
  { scaleType: 'major', intervals: [0, 2, 4, 5, 7, 9, 11, 12] },
  { scaleType: 'minor', intervals: [0, 2, 3, 5, 7, 8, 10, 12] },
  { scaleType: 'harmonic:minor', intervals: [0, 2, 3, 5, 7, 8, 11, 12] },
  { scaleType: 'melodic:minor', intervals: [0, 2, 3, 5, 7, 9, 11, 12] },
  { scaleType: 'dorian', intervals: [0, 2, 3, 5, 7, 9, 10, 12] },
  { scaleType: 'mixolydian', intervals: [0, 2, 4, 5, 7, 9, 10, 12] },
  { scaleType: 'phrygian', intervals: [0, 1, 3, 5, 7, 8, 10, 12] },
  { scaleType: 'lydian', intervals: [0, 2, 4, 6, 7, 9, 11, 12] },
  { scaleType: 'locrian', intervals: [0, 1, 3, 5, 6, 8, 10, 12] },
  { scaleType: 'major:pentatonic', intervals: [0, 2, 4, 7, 9, 12, 14, 16] },
  { scaleType: 'minor:pentatonic', intervals: [0, 3, 5, 7, 10, 12, 15, 17] },
  { scaleType: 'blues', intervals: [0, 3, 5, 6, 7, 10, 12, 15] },
  { scaleType: 'diminished', intervals: [0, 2, 3, 5, 6, 8, 9, 11] },
  { scaleType: 'chromatic', intervals: [0, 1, 2, 3, 4, 5, 6, 7] },
];

const SUPPORTED_MODS = new Set([
  '!2', '!3', '!4',
  '/2', '/3', '/4',
  '@2', '@3', '@4',
  '*2', '*3', '*4',
]);

function parsePitchMidi(atom: string): number | null {
  const match = /^([a-gA-G])([#b]?)(-?\d)?$/.exec(atom.trim());
  if (!match) return null;
  const base = NOTE_BASE[match[1].toLowerCase()];
  if (base === undefined) return null;
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  const octave = match[3] !== undefined ? Number(match[3]) : 3;
  return (octave + 1) * 12 + base + accidental;
}

function collectAtoms(node: MiniNode, out: string[]) {
  if (node.type === 'atom') {
    out.push(node.value);
    return;
  }
  if (node.type === 'rest') return;
  for (const child of node.items) collectAtoms(child, out);
}

function findMatchingScale(
  midis: number[],
): { scale: ScaleData; degreeOf: Map<number, number> } | null {
  const unique = [...new Set(midis)];
  if (unique.length === 0) return null;
  const minMidi = Math.min(...unique);
  const maxMidi = Math.max(...unique);
  if (maxMidi - minMidi > 17) return null;

  for (const { scaleType, intervals } of SCALE_INTERVALS) {
    for (let octave = 1; octave <= 7; octave++) {
      for (const { key, pc } of KEY_SEMITONES) {
        const rootMidi = (octave + 1) * 12 + pc;
        if (rootMidi > minMidi) continue;
        if (rootMidi + intervals[7] < maxMidi) continue;
        const degreeOf = new Map<number, number>();
        intervals.forEach((semi, idx) => degreeOf.set(rootMidi + semi, idx));
        if (unique.every((m) => degreeOf.has(m))) {
          return {
            scale: { selectedKey: key, selectedScaleType: scaleType, octave },
            degreeOf,
          };
        }
      }
    }
  }
  return null;
}

type PadStep = {
  degrees: number[];
  mode?: PadMode;
  mod?: string;
};

function parseAtomDegree(
  value: string,
  degreeOf?: Map<number, number>,
): number | null {
  if (degreeOf) {
    const midi = parsePitchMidi(value);
    if (midi === null) return null;
    const deg = degreeOf.get(midi);
    return deg === undefined ? null : deg;
  }
  if (!/^[0-7]$/.test(value.trim())) return null;
  return Number(value.trim());
}

function nodeToSingleStep(
  node: MiniNode,
  degreeOf?: Map<number, number>,
): PadStep | null {
  if (node.mod && !SUPPORTED_MODS.has(node.mod)) return null;

  if (node.type === 'rest') {
    return { degrees: [], mod: node.mod };
  }
  if (node.type === 'atom') {
    const deg = parseAtomDegree(node.value, degreeOf);
    if (deg === null) return null;
    return { degrees: [deg], mod: node.mod };
  }
  if (node.type === 'seq' || node.type === 'stack') {
    if (node.items.length === 0) return null;
    const degrees: number[] = [];
    for (const child of node.items) {
      if (child.type !== 'atom' || child.mod) return null;
      const deg = parseAtomDegree(child.value, degreeOf);
      if (deg === null) return null;
      degrees.push(deg);
    }
    const unique = new Set(degrees);
    if (unique.size !== degrees.length) return null;
    // Pad emits notes in ascending row order 0..7; only represent sequential
    // directly as one column if order is strictly ascending
    if (node.type !== 'stack') {
      for (let i = 1; i < degrees.length; i++) {
        if (degrees[i] <= degrees[i - 1]) return null;
      }
    }
    const mode: PadMode = node.type === 'stack' ? 'chord' : 'arp';
    return { degrees, mode: degrees.length > 1 ? mode : undefined, mod: node.mod };
  }
  return null;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function lcm(a: number, b: number): number {
  return (a * b) / gcd(a, b);
}

/**
 * Flatten a 1-bar sequence (including 1 level of nested sub-beats like
 * `[e5 [b4 c5] d5 [c5 b4]]`) into up to 16 Pad steps using `@2..@4` elongation.
 */
function barNodeToPadData(
  bar: MiniNode,
  degreeOf?: Map<number, number>,
): PadData | null {
  if (bar.mod) return null;
  const items = bar.type === 'seq' ? bar.items : [bar];
  if (items.length === 0) return null;

  // Fast path: every item maps directly to 1 Pad column
  const direct: PadStep[] = [];
  let directOk = items.length <= 16;
  if (directOk) {
    for (const item of items) {
      const step = nodeToSingleStep(item, degreeOf);
      if (!step) {
        directOk = false;
        break;
      }
      direct.push(step);
    }
  }
  if (directOk) {
    return buildPadData(direct);
  }

  // Subdivision path: flatten 1 level of nested seq items using @weight
  const subLengths: number[] = [];
  for (const item of items) {
    if (item.mod) return null;
    if (item.type === 'seq') {
      if (item.items.length < 1 || item.items.length > 4) return null;
      subLengths.push(item.items.length);
    } else {
      subLengths.push(1);
    }
  }
  const common = subLengths.reduce((acc, n) => lcm(acc, n), 1);
  if (common > 4) return null;

  const flat: PadStep[] = [];
  for (const item of items) {
    if (item.type === 'seq') {
      const weight = common / item.items.length;
      for (const child of item.items) {
        if (child.mod) return null;
        const step = nodeToSingleStep(child, degreeOf);
        if (!step) return null;
        if (weight > 1) {
          if (weight > 4) return null;
          step.mod = `@${weight}`;
        }
        flat.push(step);
      }
    } else {
      const step = nodeToSingleStep(item, degreeOf);
      if (!step) return null;
      if (common > 1) {
        if (common > 4) return null;
        step.mod = `@${common}`;
      }
      flat.push(step);
    }
  }

  if (flat.length === 0 || flat.length > 16) return null;
  return buildPadData(flat);
}

function buildPadData(steps: PadStep[]): PadData {
  const grid = createDefaultGrid();
  const columnModifiers: Record<number, CellState> = {};
  const columnModes: Record<number, PadMode> = {};

  steps.forEach((step, idx) => {
    for (const deg of step.degrees) {
      grid[idx][deg] = true;
    }
    if (step.mod) {
      columnModifiers[idx] = { type: 'modifier', value: step.mod };
    }
    if (step.mode) {
      columnModes[idx] = step.mode;
    }
  });

  return {
    steps: steps.length,
    grid,
    ...(Object.keys(columnModifiers).length ? { columnModifiers } : {}),
    ...(Object.keys(columnModes).length ? { columnModes } : {}),
  };
}

const TOP_RATE_MOD_RE = /^([*/])(\d+(?:\.\d+)?|\.\d+)$/;

function extractBarsFromVoice(voice: MiniNode): MiniNode[] | null {
  if (voice.mod) return null;
  if (voice.type === 'alt') {
    if (voice.items.length === 0 || voice.items.length > 16) return null;
    return voice.items;
  }
  return [voice];
}

function extractPadsAndRate(
  voice: MiniNode,
  degreeOf?: Map<number, number>,
): { pads: PadData[]; rate?: number } | null {
  if (voice.mod) {
    const match = TOP_RATE_MOD_RE.exec(voice.mod);
    if (!match) return null;
    const op = match[1] as '*' | '/';
    const val = Number(match[2]);
    if (!Number.isFinite(val) || val <= 0) return null;

    if (voice.type === 'alt') {
      if (voice.items.length === 0 || voice.items.length > 16) return null;
      if (op === '*') {
        // `<a b c ...>*N` steps through k items at N steps/cycle, which is
        // identical to a k-step Pad `"a b c ..."` sped up by `N / k`.
        const single = barNodeToPadData(
          { type: 'seq', items: voice.items },
          degreeOf,
        );
        if (!single) return null;
        const rate = val / voice.items.length;
        return Math.abs(rate - 1) < 1e-9
          ? { pads: [single] }
          : { pads: [single], rate };
      }
      const pads: PadData[] = [];
      for (const bar of voice.items) {
        const pad = barNodeToPadData(bar, degreeOf);
        if (!pad) return null;
        pads.push(pad);
      }
      return pads.length > 0 ? { pads, rate: 1 / val } : null;
    }

    const pad = barNodeToPadData({ ...voice, mod: undefined }, degreeOf);
    if (!pad) return null;
    const rate = op === '*' ? val : 1 / val;
    return Math.abs(rate - 1) < 1e-9 ? { pads: [pad] } : { pads: [pad], rate };
  }

  const bars = extractBarsFromVoice(voice);
  if (!bars) return null;
  const pads: PadData[] = [];
  for (const bar of bars) {
    const pad = barNodeToPadData(bar, degreeOf);
    if (!pad) return null;
    pads.push(pad);
  }
  return pads.length > 0 ? { pads } : null;
}

export type ParsedDegreePads = {
  pads: PadData[];
  rate?: number;
};

export function parseDegreeMiniToPads(pattern: string): ParsedDegreePads | null {
  const ast = parseMiniNotation(pattern);
  if (!ast) return null;
  return extractPadsAndRate(ast);
}

export type ParsedNoteVoice =
  | { kind: 'pad'; pads: PadData[]; scale: ScaleData; rate?: number }
  | { kind: 'raw'; pattern: string };

export function parsePitchedMiniToPadVoices(
  pattern: string,
): ParsedNoteVoice[] | null {
  const ast = parseMiniNotation(pattern);
  if (!ast) return null;

  // Split comma-stacked voices (including `< bar1 bar2 , bass1 bass2 >`)
  let voiceNodes: MiniNode[];
  if (
    ast.type === 'alt' &&
    !ast.mod &&
    ast.items.length === 1 &&
    ast.items[0].type === 'stack' &&
    !ast.items[0].mod
  ) {
    voiceNodes = ast.items[0].items.map((item): MiniNode =>
      item.type === 'seq' && !item.mod
        ? { type: 'alt', items: item.items }
        : item,
    );
  } else if (ast.type === 'stack' && !ast.mod) {
    voiceNodes = ast.items;
  } else {
    voiceNodes = [ast];
  }

  const results: ParsedNoteVoice[] = [];
  let anyConverted = false;

  for (const voice of voiceNodes) {
    const atoms: string[] = [];
    collectAtoms(voice, atoms);
    const midis = atoms.map(parsePitchMidi);
    const allPitched =
      midis.length > 0 && midis.every((m): m is number => m !== null);

    let converted: ParsedNoteVoice | null = null;
    if (allPitched) {
      const matched = findMatchingScale(midis as number[]);
      const parsed = matched ? extractPadsAndRate(voice, matched.degreeOf) : null;
      if (matched && parsed) {
        converted = {
          kind: 'pad',
          pads: parsed.pads,
          scale: matched.scale,
          ...(parsed.rate !== undefined ? { rate: parsed.rate } : {}),
        };
        anyConverted = true;
      }
    }

    if (converted) {
      results.push(converted);
    } else {
      results.push({ kind: 'raw', pattern: serializeMiniNotation(voice) });
    }
  }

  return anyConverted ? results : null;
}
