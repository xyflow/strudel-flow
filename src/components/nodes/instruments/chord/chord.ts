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

const chordSizes = { triad: 3, seventh: 4, ninth: 5, eleventh: 6 };
const finite = (value: unknown, fallback: number, min: number, max: number) => {
  const number = Number(value ?? fallback);
  return Number.isFinite(number)
    ? Math.min(max, Math.max(min, number))
    : fallback;
};

function chordDegrees(
  root: number,
  complexity: ChordData['chordComplexity'] = 'triad',
  inversion = 0,
  open = false,
) {
  const notes = Array.from(
    { length: chordSizes[complexity] ?? 3 },
    (_, index) => root + index * 2,
  );
  for (let i = 0; i < Math.min(inversion, notes.length - 1); i++)
    notes.push(notes.shift()! + 7);
  if (open) notes[1] += 7;
  return notes.sort((a, b) => a - b);
}

export function chordProgression(data: ChordData) {
  return (
    data.chordNotes?.map((notes) => (notes[0] ?? 0) % 7) ??
    data.chordProgression ??
    (data.pressedKeys
      ? [...data.pressedKeys].sort((a, b) => a - b)
      : [0, 5, 3, 4])
  );
}

export function chordNotes(data: ChordData) {
  return (
    data.chordNotes ??
    chordProgression(data).map((root) =>
      chordDegrees(
        root,
        data.chordComplexity,
        Math.round(finite(data.chordInversion, 0, 0, 2)),
        data.chordVoicing === 'open',
      ),
    )
  );
}

export function chordCycleCount(data: ChordData): number {
  if (data.chordBars?.length) return data.chordBars.length;
  return Math.max(1, chordNotes(data).length);
}

const NOTE_PITCH: Record<string, number> = {
  c: 0,
  'c#': 1,
  db: 1,
  d: 2,
  'd#': 3,
  eb: 3,
  e: 4,
  f: 5,
  'f#': 6,
  gb: 6,
  g: 7,
  'g#': 8,
  ab: 8,
  a: 9,
  'a#': 10,
  bb: 10,
  b: 11,
};

const DISPLAY_PITCHES = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

const NOTE_NAMES_LOWER = [
  'c',
  'c#',
  'd',
  'eb',
  'e',
  'f',
  'f#',
  'g',
  'ab',
  'a',
  'bb',
  'b',
];

export function parsePitchMidi(note: string): number | null {
  const match = /^([a-gA-G][#b]?)(-?\d)$/.exec(note.trim());
  if (!match) return null;
  const pc = NOTE_PITCH[match[1].toLowerCase()];
  if (pc === undefined) return null;
  return (Number(match[2]) + 1) * 12 + pc;
}

export function transposeNote(note: string, semitones: number): string {
  const midi = parsePitchMidi(note);
  if (midi === null) return note;
  const next = midi + semitones;
  const pc = ((next % 12) + 12) % 12;
  const oct = Math.floor(next / 12) - 1;
  return `${NOTE_NAMES_LOWER[pc]}${oct}`;
}

export function transposeBar(
  bar: PitchedChordBar,
  semitones: number,
): PitchedChordBar {
  return bar.map((chord) => ({
    ...chord,
    notes: chord.notes.map((n) => transposeNote(n, semitones)),
  }));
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
    .filter((m): m is number => m !== null);
  if (midis.length === 0) return '~';
  const bassPc = ((midis[0] % 12) + 12) % 12;
  const pcs = [...new Set(midis.map((m) => ((m % 12) + 12) % 12))];
  if (pcs.length === 1) return DISPLAY_PITCHES[pcs[0]];

  // Prefer bass pitch class as root first, then try other pitch classes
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
  // Subset match on bass root (e.g. rootless/shell voicings like [g2,f3,b3,d4] -> G7)
  const bassRel = new Set(pcs.map((pc) => (pc - bassPc + 12) % 12));
  if (bassRel.has(4) && bassRel.has(10)) return `${DISPLAY_PITCHES[bassPc]}7`;
  if (bassRel.has(3) && bassRel.has(10)) return `${DISPLAY_PITCHES[bassPc]}m7`;
  if (bassRel.has(4) && bassRel.has(11))
    return `${DISPLAY_PITCHES[bassPc]}maj7`;
  if (bassRel.has(5) && bassRel.has(10))
    return `${DISPLAY_PITCHES[bassPc]}7sus4`;
  return DISPLAY_PITCHES[bassPc];
}

function serializePitchedChord(chord: PitchedChord): string {
  const body = `[${chord.notes.join(',')}]`;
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
  if (!parts.every((part) => parsePitchMidi(part) !== null)) return null;
  const weight = match[2] ? Number(match[2]) : undefined;
  return { notes: parts, ...(weight ? { weight } : {}) };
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
    // Consume optional @N weight immediately after closing bracket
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
  const inner = trimmed.slice(1, -1).trim();
  const subTokens = splitBracketItems(inner);
  if (!subTokens || subTokens.length === 0) return null;
  const chords: PitchedChord[] = [];
  for (const sub of subTokens) {
    const parsed = parseSingleChordToken(sub);
    if (!parsed) return null;
    chords.push(parsed);
  }
  return chords;
}

export function parseChordProgressionSections(
  pattern: string,
): PitchedChordBar[][] | null {
  const trimmed = pattern.trim();
  if (!trimmed.startsWith('<') || !trimmed.endsWith('>')) return null;
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return null;

  // Split into sections on blank lines if present
  const rawSections = inner
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const sections: PitchedChordBar[][] = [];
  for (const rawSection of rawSections) {
    const tokens = splitBracketItems(rawSection);
    if (!tokens || tokens.length === 0) return null;
    const bars: PitchedChordBar[] = [];
    for (const token of tokens) {
      const bar = parseBarToken(token);
      if (!bar) return null;
      bars.push(bar);
    }
    // Chunk very long single-paragraph progressions into 8-bar Chord nodes
    if (rawSections.length === 1 && bars.length > 8) {
      for (let i = 0; i < bars.length; i += 8) {
        sections.push(bars.slice(i, i + 8));
      }
    } else {
      sections.push(bars);
    }
  }
  return sections.length > 0 ? sections : null;
}

export function singleChordPattern(data: ChordData): string {
  if (data.chordBars?.length) {
    return serializeChordBars(data.chordBars);
  }
  const notes = chordNotes(data);
  if (!notes.length) return '';
  const chords = notes.map((chord) =>
    chord.length ? `[${chord.join(',')}]` : '~',
  );
  const scale = `${data.selectedKey ?? DEFAULTS.selectedKey}${data.octave ?? DEFAULTS.octave}:${data.scaleType ?? DEFAULTS.scaleType}`;
  return `n(${JSON.stringify(`<${chords.join(' ')}>`)}).scale(${JSON.stringify(scale)})`;
}

const PITCHES = [
  'C',
  'C♯',
  'D',
  'E♭',
  'E',
  'F',
  'F♯',
  'G',
  'A♭',
  'A',
  'B♭',
  'B',
];
const KEY_PITCH: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

const DEGREES = {
  major: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
  minor: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
};
export const PRESETS = [
  { label: 'Home', steps: [0, 5, 3, 4] },
  { label: 'Turnaround', steps: [1, 4, 0, 0] },
  { label: 'Descending', steps: [0, 6, 5, 4] },
];

export const DEFAULTS = {
  selectedKey: 'C',
  octave: 4,
  scaleType: 'major',
} as const;

export function generatePattern(data: ChordData, strudelString: string) {
  const pattern = singleChordPattern(data);
  if (!pattern) return strudelString;
  return strudelString ? `stack(${strudelString}, ${pattern})` : pattern;
}

export function chordLabels(data: ChordData) {
  const scaleType = data.scaleType ?? DEFAULTS.scaleType;
  const degrees = DEGREES[scaleType] ?? DEGREES.major;
  const scale =
    scaleType === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const pitch = (degree: number) =>
    (KEY_PITCH[data.selectedKey ?? DEFAULTS.selectedKey] ?? 0) +
    scale[degree % 7] +
    Math.floor(degree / 7) * 12;
  const noteName = (degree: number) => PITCHES[pitch(degree) % 12];
  const chordName = (degree: number) =>
    `${noteName(degree)}${degrees[degree]?.includes('°') ? '°' : degrees[degree] === degrees[degree]?.toLowerCase() ? 'm' : ''}`;
  const noteLabel = (note: number) =>
    `${noteName(note)}${(data.octave ?? DEFAULTS.octave) + Math.floor(pitch(note) / 12)}`;
  return { scaleType, degrees, noteName, noteLabel, chordName };
}
