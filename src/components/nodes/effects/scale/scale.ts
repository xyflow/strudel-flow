import { KEY_OPTIONS, SCALE_TYPE_OPTIONS } from '@/data/sounds';

export type ScaleData = {
  selectedKey?: string;
  selectedScaleType?: string;
  octave?: number;
};

export const DEFAULTS = {
  selectedKey: 'C',
  selectedScaleType: 'major',
  octave: 3,
} as const;

const FLAT_TO_SHARP: Record<string, string> = {
  db: 'C#',
  eb: 'D#',
  gb: 'F#',
  ab: 'G#',
  bb: 'A#',
};

const VALID_KEYS = new Set(KEY_OPTIONS.map((k) => k.value));
const VALID_SCALES = new Set(SCALE_TYPE_OPTIONS.map((s) => s.value));

export function parseScaleString(value: string): ScaleData | null {
  const match = /^([a-gA-G][#b]?)(\d)?:(.+)$/.exec(value.trim());
  if (!match) return null;
  const rawKey = match[1];
  const normalizedKey =
    FLAT_TO_SHARP[rawKey.toLowerCase()] ??
    `${rawKey[0].toUpperCase()}${rawKey.slice(1)}`;
  const scaleType = match[3].trim().toLowerCase();
  if (!VALID_KEYS.has(normalizedKey) || !VALID_SCALES.has(scaleType)) {
    return null;
  }
  const octave = match[2] ? Number(match[2]) : DEFAULTS.octave;
  if (!Number.isInteger(octave) || octave < 1 || octave > 8) return null;
  return {
    selectedKey: normalizedKey,
    selectedScaleType: scaleType,
    octave,
  };
}

export function formatScaleString(data: ScaleData): string {
  const key = data.selectedKey || DEFAULTS.selectedKey;
  const octave = data.octave ?? DEFAULTS.octave;
  const scaleType = data.selectedScaleType || DEFAULTS.selectedScaleType;
  return `${key}${octave}:${scaleType}`;
}

export function generatePattern(data: ScaleData, strudelString: string) {
  const scale = formatScaleString(data);
  return strudelString
    ? `${strudelString}.scale(${JSON.stringify(scale)})`
    : `scale(${JSON.stringify(scale)})`;
}
