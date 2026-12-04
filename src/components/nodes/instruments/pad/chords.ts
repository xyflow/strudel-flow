import { parseMiniNotation } from '@/lib/strudel/mini-notation';

export type PitchedChord = {
  notes: string[];
  weight?: number;
};

export type PitchedChordBar = PitchedChord[];

export type ChordPadData = {
  chords?: string[];
  offset?: string;
  voicing?: boolean;
};

export const DEFAULT_CHORDS = ['CM7', 'Am7', 'FM7', 'G7'];

export const CHORD_ROOTS = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

// Exact chord quality keys supported by Strudel's `ireal` voicing dictionary
export const CHORD_QUALITIES: { value: string; label: string; intervals: number[] }[] = [
  { value: '', label: 'Maj', intervals: [0, 4, 7] },
  { value: 'm', label: 'Min', intervals: [0, 3, 7] },
  { value: '7', label: '7', intervals: [0, 4, 7, 10] },
  { value: 'm7', label: 'm7', intervals: [0, 3, 7, 10] },
  { value: 'M7', label: 'Maj7', intervals: [0, 4, 7, 11] },
  { value: '9', label: '9', intervals: [0, 4, 7, 10, 2] },
  { value: 'm9', label: 'm9', intervals: [0, 3, 7, 10, 2] },
  { value: 'M9', label: 'Maj9', intervals: [0, 4, 7, 11, 2] },
  { value: '6', label: '6', intervals: [0, 4, 7, 9] },
  { value: 'm6', label: 'm6', intervals: [0, 3, 7, 9] },
  { value: 'o', label: 'Dim', intervals: [0, 3, 6] },
  { value: 'o7', label: 'Dim7', intervals: [0, 3, 6, 9] },
  { value: 'aug', label: 'Aug', intervals: [0, 4, 8] },
  { value: '2', label: 'Sus2', intervals: [0, 2, 7] },
  { value: 'sus', label: 'Sus4', intervals: [0, 5, 7] },
  { value: 'add9', label: 'Add9', intervals: [0, 4, 7, 2] },
];

const VOICING_QUALITY_ALIAS: Record<string, string> = {
  maj7: 'M7',
  Maj7: 'M7',
  maj9: 'M9',
  Maj9: 'M9',
  dim: 'o',
  dim7: 'o7',
  sus4: 'sus',
  sus2: '2',
  m7b5: 'h7',
};

function toStrudelChordSymbol(symbol: string): string {
  const trimmed = symbol.trim();
  if (!trimmed || trimmed === '~') return '~';
  const match = /^([A-Ga-g][#b]?)(.*)$/.exec(trimmed);
  if (!match) return trimmed;
  const [, root, quality] = match;
  const mapped = VOICING_QUALITY_ALIAS[quality] ?? quality;
  return `${root}${mapped}`;
}

const NOTE_PITCH: Record<string, number> = {
  c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5,
  'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11,
};

const DISPLAY_ROOTS = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
];

const CHORD_TEMPLATES: { intervals: number[]; suffix: string }[] = [
  { intervals: [0, 4, 7, 11], suffix: 'M7' },
  { intervals: [0, 4, 7, 10], suffix: '7' },
  { intervals: [0, 3, 7, 10], suffix: 'm7' },
  { intervals: [0, 3, 6, 10], suffix: 'h7' },
  { intervals: [0, 3, 6, 9], suffix: 'o7' },
  { intervals: [0, 4, 7, 9], suffix: '6' },
  { intervals: [0, 3, 7, 9], suffix: 'm6' },
  { intervals: [0, 4, 8], suffix: 'aug' },
  { intervals: [0, 4, 7], suffix: '' },
  { intervals: [0, 3, 7], suffix: 'm' },
  { intervals: [0, 3, 6], suffix: 'o' },
  { intervals: [0, 5, 7], suffix: 'sus' },
  { intervals: [0, 2, 7], suffix: '2' },
];

const QUALITY_INTERVALS: Record<string, number[]> = {
  ...Object.fromEntries(CHORD_QUALITIES.map((q) => [q.value, q.intervals])),
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 2],
  '+': [0, 4, 8],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  h7: [0, 3, 6, 10],
  m7b5: [0, 3, 6, 10],
  '7b9': [0, 4, 7, 10, 1],
  '13': [0, 4, 7, 10, 9],
  '7sus4': [0, 5, 7, 10],
};

export function splitChordSymbol(symbol: string): {
  root: string;
  quality: string;
} {
  const trimmed = symbol.trim();
  if (!trimmed || trimmed === '~') return { root: '~', quality: '' };
  const match = /^([A-Ga-g])([#b]?)(.*)$/.exec(trimmed);
  if (!match) return { root: 'C', quality: '' };
  const rawRoot = `${match[1].toUpperCase()}${match[2]}`;
  const pc = NOTE_PITCH[rawRoot.toLowerCase()];
  const root = pc !== undefined ? DISPLAY_ROOTS[pc] : rawRoot;
  return { root, quality: match[3] };
}

export function chordSymbolToPcs(symbol: string): Set<number> {
  const { root, quality } = splitChordSymbol(symbol);
  if (root === '~') return new Set();
  const rootPc = NOTE_PITCH[root.toLowerCase()];
  if (rootPc === undefined) return new Set();
  const intervals =
    QUALITY_INTERVALS[quality] ??
    (quality.startsWith('m') && !quality.startsWith('maj')
      ? [0, 3, 7]
      : [0, 4, 7]);
  return new Set(intervals.map((iv) => (rootPc + iv) % 12));
}

export function parsePitchMidi(note: string): number | null {
  const match = /^([a-gA-G][#b]?)(-?\d)?$/.exec(note.trim());
  if (!match) return null;
  const pc = NOTE_PITCH[match[1].toLowerCase()];
  if (pc === undefined) return null;
  const octave = match[2] !== undefined ? Number(match[2]) : 3;
  return (octave + 1) * 12 + pc;
}

function normalizePitchName(note: string): string | null {
  const match = /^([a-gA-G][#b]?)(-?\d)?$/.exec(note.trim());
  if (!match) return null;
  const name = match[1].toLowerCase();
  if (NOTE_PITCH[name] === undefined) return null;
  const octave = match[2] !== undefined ? match[2] : '3';
  return `${name}${octave}`;
}

export function detectChordNameFromPcs(pcs: number[]): string {
  const unique = [...new Set(pcs.map((pc) => ((pc % 12) + 12) % 12))].sort(
    (a, b) => a - b,
  );
  if (unique.length === 0) return '~';
  if (unique.length === 1) return DISPLAY_ROOTS[unique[0]];

  for (const root of unique) {
    const rel = new Set(unique.map((pc) => (pc - root + 12) % 12));
    for (const template of CHORD_TEMPLATES) {
      if (
        template.intervals.length === rel.size &&
        template.intervals.every((iv) => rel.has(iv))
      ) {
        return `${DISPLAY_ROOTS[root]}${template.suffix}`;
      }
    }
  }
  const bass = unique[0];
  const bassRel = new Set(unique.map((pc) => (pc - bass + 12) % 12));
  if (bassRel.has(4) && bassRel.has(10)) return `${DISPLAY_ROOTS[bass]}7`;
  if (bassRel.has(3) && bassRel.has(10)) return `${DISPLAY_ROOTS[bass]}m7`;
  if (bassRel.has(4) && bassRel.has(11)) return `${DISPLAY_ROOTS[bass]}M7`;
  if (bassRel.has(4) && bassRel.has(7)) return DISPLAY_ROOTS[bass];
  if (bassRel.has(3) && bassRel.has(7)) return `${DISPLAY_ROOTS[bass]}m`;
  return DISPLAY_ROOTS[bass];
}

export function resolveChordList(data: ChordPadData): string[] {
  if (Array.isArray(data.chords) && data.chords.length > 0) return data.chords;
  return DEFAULT_CHORDS;
}

export function chordCycleCount(data: ChordPadData): number {
  return Math.max(1, resolveChordList(data).length);
}

export function generateChordPattern(data: ChordPadData, strudelString: string) {
  const chords = resolveChordList(data);
  if (chords.every((c) => !c.trim() || c.trim() === '~')) {
    return strudelString;
  }
  const inner = chords.map(toStrudelChordSymbol).join(' ');
  const offset = data.offset?.trim();
  const base = `chord(${JSON.stringify(`<${inner}>`)})`;
  const withOffset = offset ? `${base}.offset(${JSON.stringify(offset)})` : base;
  const call = data.voicing === false ? withOffset : `${withOffset}.voicing()`;
  return strudelString ? `stack(${strudelString}, ${call})` : call;
}

export function parseChordSymbolPattern(pattern: string): string[] | null {
  const trimmed = pattern.trim();
  const unwrapped =
    trimmed.startsWith('<') && trimmed.endsWith('>')
      ? trimmed.slice(1, -1).trim()
      : trimmed;
  if (!unwrapped || /[[<>(),]/.test(unwrapped)) return null;
  const tokens = unwrapped.split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.length > 16) return null;
  const valid = tokens.every(
    (token) => token === '~' || /^[A-Ga-g][#b]?[A-Za-z0-9#b+^°/-]*$/.test(token),
  );
  return valid ? tokens : null;
}

export function chordBarsToChordPadData(bars: PitchedChordBar[]): ChordPadData {
  const chords = bars
    .flat()
    .slice(0, 16)
    .map((chord) => {
      const pcs = chord.notes
        .map(parsePitchMidi)
        .filter((m): m is number => m !== null)
        .map((m) => ((m % 12) + 12) % 12);
      return detectChordNameFromPcs(pcs);
    });
  return { chords: chords.length ? chords : DEFAULT_CHORDS, voicing: true };
}

function parseSingleChordToken(token: string): PitchedChord | null {
  const match = /^\[([^[\]]+)\](?:@(\d+))?$/.exec(token.trim());
  if (!match) return null;
  const parts = match[1].split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const normalized = parts.map(normalizePitchName);
  if (normalized.some((part) => part === null)) return null;
  const weight = match[2] ? Number(match[2]) : undefined;
  return { notes: normalized as string[], ...(weight ? { weight } : {}) };
}

function splitBracketItems(text: string): string[] | null {
  const items: string[] = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length) break;
    if (text[i] !== '[') return null;
    let depth = 0;
    const start = i;
    while (i < text.length) {
      if (text[i] === '[') depth++;
      else if (text[i] === ']') {
        depth--;
        if (depth === 0) {
          i++;
          break;
        }
      }
      i++;
    }
    if (depth !== 0) return null;
    if (text[i] === '@') {
      i++;
      while (i < text.length && /\d/.test(text[i])) i++;
    }
    items.push(text.slice(start, i));
  }
  return items;
}

function parseBarToken(token: string): PitchedChordBar | null {
  const single = parseSingleChordToken(token);
  if (single) return [single];
  const trimmed = token.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null;
  const subTokens = splitBracketItems(trimmed.slice(1, -1).trim());
  if (!subTokens || subTokens.length === 0) return null;
  const chords: PitchedChord[] = [];
  for (const sub of subTokens) {
    const parsed = parseSingleChordToken(sub);
    if (!parsed) return null;
    chords.push(parsed);
  }
  return chords;
}

export type ParsedChordPattern = {
  sections: PitchedChordBar[][];
  rateMod?: { op: '/' | '*'; value: number };
};

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function lcm(a: number, b: number): number {
  return (a * b) / gcd(a, b);
}

function parseRateMod(
  mod?: string,
): { op: '/' | '*'; value: number } | null | undefined {
  if (!mod) return undefined;
  const match = /^([/*])(\d+(?:\.\d+)?|\.\d+)$/.exec(mod);
  if (!match) return null;
  const value = Number(match[2]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { op: match[1] as '/' | '*', value };
}

function parseStackedChordPattern(pattern: string): ParsedChordPattern | null {
  const ast = parseMiniNotation(pattern);
  if (!ast || ast.type !== 'stack' || ast.items.length < 2) return null;
  const rateMod = parseRateMod(ast.mod);
  if (rateMod === null) return null;

  const voices: (string | null)[][] = [];
  for (const item of ast.items) {
    if (item.mod) return null;
    if (item.type === 'atom') {
      const pitch = normalizePitchName(item.value);
      if (!pitch) return null;
      voices.push([pitch]);
    } else if (item.type === 'alt' && item.items.length > 0) {
      const seq: (string | null)[] = [];
      for (const child of item.items) {
        if (child.mod) return null;
        if (child.type === 'rest') {
          seq.push(null);
        } else if (child.type === 'atom') {
          const pitch = normalizePitchName(child.value);
          if (!pitch) return null;
          seq.push(pitch);
        } else {
          return null;
        }
      }
      voices.push(seq);
    } else {
      return null;
    }
  }

  const barCount = voices.reduce((acc, v) => lcm(acc, v.length), 1);
  if (barCount < 1 || barCount > 16) return null;

  const bars: PitchedChordBar[] = [];
  for (let i = 0; i < barCount; i++) {
    const notes: string[] = [];
    for (const voice of voices) {
      const note = voice[i % voice.length];
      if (note && !notes.includes(note)) notes.push(note);
    }
    bars.push([{ notes }]);
  }

  const sections: PitchedChordBar[][] = [];
  if (bars.length > 8) {
    for (let i = 0; i < bars.length; i += 8) sections.push(bars.slice(i, i + 8));
  } else {
    sections.push(bars);
  }
  return { sections, ...(rateMod ? { rateMod } : {}) };
}

export function parseChordProgressionSections(
  pattern: string,
): ParsedChordPattern | null {
  const trimmed = pattern.trim();
  const outerModMatch = /^<([\s\S]+)>([/*](?:\d+(?:\.\d+)?|\.\d+))?$/.exec(trimmed);
  if (outerModMatch) {
    const inner = outerModMatch[1].trim();
    const rateMod = parseRateMod(outerModMatch[2]);
    if (inner && rateMod !== null) {
      const rawSections = inner
        .split(/\n\s*\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const sections: PitchedChordBar[][] = [];
      let ok = true;
      for (const rawSection of rawSections) {
        const tokens = splitBracketItems(rawSection);
        if (!tokens || tokens.length === 0) {
          ok = false;
          break;
        }
        const bars: PitchedChordBar[] = [];
        for (const token of tokens) {
          const bar = parseBarToken(token);
          if (!bar) {
            ok = false;
            break;
          }
          bars.push(bar);
        }
        if (!ok) break;
        if (rawSections.length === 1 && bars.length > 8) {
          for (let i = 0; i < bars.length; i += 8) sections.push(bars.slice(i, i + 8));
        } else {
          sections.push(bars);
        }
      }
      if (ok && sections.length > 0) {
        return { sections, ...(rateMod ? { rateMod } : {}) };
      }
    }
  }

  return parseStackedChordPattern(trimmed);
}
