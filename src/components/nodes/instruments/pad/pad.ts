import type { CellState, StepGroupMode } from './modifiers';

export type PadMode = StepGroupMode;

export type PadData = {
  steps?: number;
  mode?: PadMode;
  grid?: boolean[][];
  columnModifiers?: Record<number, CellState>;
  columnModes?: Record<number, PadMode>;
};

export const NOTES = ['0', '1', '2', '3', '4', '5', '6', '7'];

export const DEFAULTS = {
  steps: 8,
  mode: 'arp' as PadMode,
} as const;

export const createDefaultGrid = (): boolean[][] =>
  Array.from({ length: 16 }, () => Array(8).fill(false));

function applyModifier(pattern: string, modifier?: CellState): string {
  if (modifier && modifier.type === 'modifier') {
    return modifier.value === 'rarely'
      ? `rarely(${pattern})`
      : `${pattern}${modifier.value}`;
  }
  return pattern;
}

function formatGroup(notes: string[], mode: PadMode): string {
  if (notes.length === 1) return notes[0];
  if (mode === 'alt') return `<${notes.join(' ')}>`;
  if (mode === 'chord') return `[${notes.join(',')}]`;
  return `[${notes.join(' ')}]`;
}

export function generatePattern(data: PadData, strudelString: string) {
  const grid = data.grid || createDefaultGrid();
  const columnModifiers = data.columnModifiers || {};
  const columnModes = data.columnModes || {};
  const defaultMode = data.mode || DEFAULTS.mode;

  const generateStepPattern = (row: boolean[], stepIdx: number) => {
    const individualNotes = row
      .map((on, noteIdx) => (on ? NOTES[noteIdx] : null))
      .filter((n): n is string => Boolean(n));

    if (individualNotes.length === 0) return '';

    const stepMode = columnModes[stepIdx] ?? defaultMode;
    const stepPattern = formatGroup(individualNotes, stepMode);
    return applyModifier(stepPattern, columnModifiers[stepIdx]);
  };

  const steps = data.steps || DEFAULTS.steps;
  const stepPatternsWithEmpty = grid.slice(0, steps).map((row, stepIdx) => {
    const step = generateStepPattern(row, stepIdx);
    return step === '' ? '~' : step;
  });
  const pattern = stepPatternsWithEmpty.join(' ');

  if (!pattern || !pattern.trim() || /^[~\s]*$/.test(pattern.trim())) {
    return strudelString;
  }

  return strudelString
    ? `${strudelString}.n(${JSON.stringify(pattern)})`
    : `n(${JSON.stringify(pattern)})`;
}
