export type VoiceData = {
  sound?: string;
  bank?: string;
  soundCall?: string;
};

export const DEFAULT_SOUND = '';

export function generatePattern(data: VoiceData, strudelString: string) {
  if (!data.sound) return strudelString;

  const soundCall = `${data.soundCall === 's' ? 's' : 'sound'}(${JSON.stringify(data.sound)})`;
  const base = strudelString ? `${strudelString}.${soundCall}` : soundCall;
  const bank = data.bank?.trim();
  return bank ? `${base}.bank(${JSON.stringify(bank)})` : base;
}
