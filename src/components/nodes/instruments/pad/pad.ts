import type { CellState } from '../../shared/modifiers';

export type PadMode = 'arp' | 'chord' | 'alt';

export type PadData = {
  steps?: number;
  mode?: PadMode;
  cycleRate?: string;
  octave?: number;
  selectedKey?: string;
  selectedScaleType?: string;
  grid?: boolean[][];
  columnModifiers?: Record<number, CellState>;
  columnModes?: Record<number, PadMode>;
};

export const NOTES = ['0', '1', '2', '3', '4', '5', '6', '7'];

function applyColumnModifier(pattern: string, modifier: CellState): string {
  return modifier.type === 'modifier' ? `${pattern}${modifier.value}` : pattern;
}

export const DEFAULTS = {
  steps: 5,
  mode: 'arp' as PadMode,
  cycleRate: '',
  octave: 3,
  selectedKey: 'C',
  selectedScaleType: 'major',
} as const;

export const createDefaultGrid = (): boolean[][] =>
  Array.from({ length: 16 }, () => Array(8).fill(false));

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

    const columnModifier = columnModifiers[stepIdx];
    if (columnModifier && columnModifier.type !== 'off') {
      return applyColumnModifier(stepPattern, columnModifier);
    }

    return stepPattern;
  };

  const steps = data.steps || DEFAULTS.steps;
  const stepPatternsWithEmpty = grid.slice(0, steps).map((row, stepIdx) => {
    const step = generateStepPattern(row, stepIdx);
    return step === '' ? '~' : step;
  });
  let pattern = stepPatternsWithEmpty.join(' ');

  if (!pattern || !pattern.trim() || /^[~\s]*$/.test(pattern.trim())) {
    return strudelString;
  }
  if (data.cycleRate) {
    pattern = `[${pattern}]${data.cycleRate}`;
  }
  const octavePart = data.octave ? data.octave : '';
  const scale = `${data.selectedKey || DEFAULTS.selectedKey}${octavePart}:${data.selectedScaleType || DEFAULTS.selectedScaleType}`;

  return strudelString
    ? `${strudelString}.n(${JSON.stringify(pattern)}).scale(${JSON.stringify(scale)})`
    : `n(${JSON.stringify(pattern)}).scale(${JSON.stringify(scale)})`;
}
