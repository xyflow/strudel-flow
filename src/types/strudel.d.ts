declare module '@strudel/web' {
  export const soundMap: {
    subscribe(listener: (sounds: Record<string, unknown>) => void): () => void;
  };
  export type StrudelSession = {
    scheduler: { now: () => number };
    state: { evalError?: unknown };
  };

  export function initStrudel(options?: {
    prebake?: () => Promise<void> | void;
  }): Promise<StrudelSession>;
  export function initAudio(): Promise<void>;
  export function getAudioContext(): AudioContext;
  export function evaluate(code: string): Promise<unknown>;
  export function hush(): void;
  export function samples(
    source: string | Record<string, string | string[]>,
    baseUrl?: string,
  ): Promise<unknown>;
  export function aliasBank(url: string): Promise<unknown>;
  export function mini(pattern: string): {
    queryArc(start: number, end: number): { value: unknown }[];
  };
  export function transpiler(
    code: string,
    options: { emitWidgets: boolean },
  ): unknown;

  export class Pattern {
    analyze(id: string | number): Pattern;
    _scope(options?: { id?: string | number }): Pattern;
    _tscope(options?: { id?: string | number }): Pattern;
    pws?(value: unknown): Pattern;
    pwsweep?(value: unknown): Pattern;
  }

  export const analysers: Record<string, AnalyserNode | undefined>;
  export function drawTimeScope(
    analyser: AnalyserNode | undefined,
    options: {
      id: string;
      ctx: CanvasRenderingContext2D;
      scale: number;
      pos: number;
      color: string;
    },
  ): void;
}

declare module '@strudel/soundfonts' {
  export function registerSoundfonts(): Promise<void> | void;
}

declare module 'hydra-synth' {
  export interface HydraOptions {
    canvas?: HTMLCanvasElement;
    width?: number;
    height?: number;
    makeGlobal?: boolean;
    autoLoop?: boolean;
    detectAudio?: boolean;
    enableStreamCapture?: boolean;
  }
  export default class Hydra {
    constructor(options?: HydraOptions);
    synth: Record<string, unknown>;
    setResolution(width: number, height: number): void;
    hush(): void;
  }
}
