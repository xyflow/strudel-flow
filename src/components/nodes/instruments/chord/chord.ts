import { parseMiniNotation } from '@/lib/strudel/mini-notation';

export type PitchedChord = {
  notes: string[];
  weight?: number;
};

export type PitchedChordBar = PitchedChord[];

export type ChordData = {
  scaleType?: 'major' | 'minor';
  octave?: number;
  selectedKey?: string;
  chordComplexity?: 'triad' | 'seventh' | 'ninth' | 'eleventh';
  pressedKeys?: number[];
  chordProgression?: number[];
  chordNotes?: number[][];
  chordBars?: PitchedChordBar[];
  chordInversion?: number;
  chordVoicing?: 'close' | 'open';
};

const NOTE_PITCH: Record<string, number> = {
  c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5,
  'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11,
};

const DISPLAY_PITCHES = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
];

const NOTE_NAMES_LOWER = [
  'c', 'c#', 'd', 'eb', 'e', 'f', 'f#', 'g', 'ab', 'a', 'bb', 'b',
];

export const DEFAULT_CHORD_BARS: PitchedChordBar[] = [
  [{ notes: ['c4', 'e4', 'g4'] }],
  [{ notes: ['a3', 'c4', 'e4'] }],
  [{ notes: ['f3', 'a3', 'c4'] }],
  [{ notes: ['g3', 'b3', 'd4'] }],
];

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

export function midiToNoteName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_LOWER[pc]}${oct}`;
}

export function legacyToChordBars(data: ChordData): PitchedChordBar[] {
  if (data.chordBars?.length) return data.chordBars;
  if (!data.chordProgression && !data.chordNotes && !data.pressedKeys) {
    return DEFAULT_CHORD_BARS;
  }
  const keyPc = NOTE_PITCH[(data.selectedKey ?? 'C').toLowerCase()] ?? 0;
  const octave = data.octave ?? 4;
  const scale =
    data.scaleType === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const size = { triad: 3, seventh: 4, ninth: 5, eleventh: 6 }[
    data.chordComplexity ?? 'triad'
  ];
  const degreeToMidi = (deg: number) =>
    (octave + 1) * 12 + keyPc + scale[((deg % 7) + 7) % 7] + Math.floor(deg / 7) * 12;

  const chords =
    data.chordNotes ??
    (data.chordProgression ?? data.pressedKeys ?? [0, 5, 3, 4]).map((root) =>
      Array.from({ length: size }, (_, i) => root + i * 2),
    );
  return chords.map((degs) => [
    { notes: degs.map((d) => midiToNoteName(degreeToMidi(d))) },
  ]);
}

export function chordCycleCount(data: ChordData): number {
  return Math.max(1, legacyToChordBars(data).length);
}

const CHORD_TEMPLATES: { intervals: number[]; suffix: string }[] = [
  { intervals: [0, 4, 7, 11], suffix: 'maj7' },
  { intervals: [0, 4, 7, 10], suffix: '7' },
  { intervals: [0, 3, 7, 10], suffix: 'm7' },
  { intervals: [0, 3, 6, 10], suffix: 'm7b5' },
  { intervals: [0, 3, 6, 9], suffix: 'dim7' },
  { intervals: [0, 4, 7, 9], suffix: '6' },
  { intervals: [0, 3, 7, 9], suffix: 'm6' },
  { intervals: [0, 4, 10, 1], suffix: '7b9' },
  { intervals: [0, 4, 7, 10, 1], suffix: '7b9' },
  { intervals: [0, 5, 7, 10], suffix: '7sus4' },
  { intervals: [0, 2, 7, 10], suffix: '9sus' },
  { intervals: [0, 4, 8], suffix: '+' },
  { intervals: [0, 4, 7], suffix: '' },
  { intervals: [0, 3, 7], suffix: 'm' },
  { intervals: [0, 3, 6], suffix: 'dim' },
  { intervals: [0, 5, 7], suffix: 'sus4' },
  { intervals: [0, 2, 7], suffix: 'sus2' },
];

export function detectChordName(notes: string[]): string {
  const midis = notes
    .map(parsePitchMidi)
    .filter((m): m is number => m !== null)
    .sort((a, b) => a - b);
  if (midis.length === 0) return '~';
  const bassPc = ((midis[0] % 12) + 12) % 12;
  const pcs = [...new Set(midis.map((m) => ((m % 12) + 12) % 12))];
  if (pcs.length === 1) return DISPLAY_PITCHES[pcs[0]];

  const roots = [bassPc, ...pcs.filter((pc) => pc !== bassPc)];
  for (const root of roots) {
    const rel = new Set(pcs.map((pc) => (pc - root + 12) % 12));
    for (const template of CHORD_TEMPLATES) {
      if (
        template.intervals.length === rel.size &&
        template.intervals.every((iv) => rel.has(iv))
      ) {
        return `${DISPLAY_PITCHES[root]}${template.suffix}`;
      }
    }
  }
  const bassRel = new Set(pcs.map((pc) => (pc - bassPc + 12) % 12));
  if (bassRel.has(4) && bassRel.has(10)) return `${DISPLAY_PITCHES[bassPc]}7`;
  if (bassRel.has(3) && bassRel.has(10)) return `${DISPLAY_PITCHES[bassPc]}m7`;
  if (bassRel.has(4) && bassRel.has(11)) return `${DISPLAY_PITCHES[bassPc]}maj7`;
  if (bassRel.has(5) && bassRel.has(10)) return `${DISPLAY_PITCHES[bassPc]}7sus4`;
  return DISPLAY_PITCHES[bassPc];
}

function serializePitchedChord(chord: PitchedChord): string {
  if (chord.notes.length === 0) return '~';
  const body =
    chord.notes.length === 1 ? chord.notes[0] : `[${chord.notes.join(',')}]`;
  return chord.weight && chord.weight !== 1 ? `${body}@${chord.weight}` : body;
}

export function serializeChordBars(bars: PitchedChordBar[]): string {
  const barStrings = bars.map((bar) => {
    if (bar.length === 0) return '~';
    if (bar.length === 1) return serializePitchedChord(bar[0]);
    return `[${bar.map(serializePitchedChord).join(' ')}]`;
  });
  return `note(${JSON.stringify(`<${barStrings.join(' ')}>`)})`;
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

function parseRateMod(mod?: string): { op: '/' | '*'; value: number } | null | undefined {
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

export function singleChordPattern(data: ChordData): string {
  const bars = legacyToChordBars(data);
  return bars.length ? serializeChordBars(bars) : '';
}

export function generatePattern(data: ChordData, strudelString: string) {
  const pattern = singleChordPattern(data);
  if (!pattern) return strudelString;
  return strudelString ? `stack(${strudelString}, ${pattern})` : pattern;
}
