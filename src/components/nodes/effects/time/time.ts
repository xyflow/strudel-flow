export type TimeDirection = 'forward' | 'reverse' | 'pingpong';

export type TimeData = {
  direction?: TimeDirection;
  rate?: number | string;
  lateOffset?: number | string;
};

export const DEFAULTS = {
  direction: 'forward' as TimeDirection,
  rate: 1,
  lateOffset: 0,
} as const;

export function generatePattern(data: TimeData, input: string) {
  const rate = Number(data.rate ?? DEFAULTS.rate);
  const direction = data.direction ?? DEFAULTS.direction;
  const lateOffset = Number(data.lateOffset ?? DEFAULTS.lateOffset);
  const calls: string[] = [];
  if (Number.isFinite(rate) && rate !== 1) calls.push(`fast(${rate})`);
  if (direction === 'reverse') calls.push('rev()');
  if (direction === 'pingpong') calls.push('palindrome()');
  if (Number.isFinite(lateOffset) && lateOffset !== 0)
    calls.push(`late(${lateOffset})`);
  return [input, ...calls].filter(Boolean).join('.');
}
