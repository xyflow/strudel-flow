import { useEffect, useMemo, useRef } from 'react';
import { useAppStore } from '@/store/app-store';
import { generateOutput, setSchedulerNow } from '@/lib/strudel/compiler';
import {
  Pattern,
  aliasBank,
  evaluate,
  getAudioContext,
  hush,
  initAudio,
  initStrudel,
  samples,
  type StrudelSession,
} from '@strudel/web';
import { registerSoundfonts } from '@strudel/soundfonts';

Pattern.prototype._scope = function ({ id = 1 } = {}) {
  return this.analyze(id);
};
Pattern.prototype._tscope = Pattern.prototype._scope;
// Shorthand alias used in newer Strudel snippets
if (!Pattern.prototype.pws && Pattern.prototype.pwsweep) {
  Pattern.prototype.pws = Pattern.prototype.pwsweep;
}

const STRUDEL_CDN = 'https://strudel.b-cdn.net';
const loadedSampleSources = new Set<string>();
let audioInitPromise: Promise<void> | null = null;

const ready: Promise<StrudelSession> = initStrudel().then(
  (session: StrudelSession) => {
    setSchedulerNow(() => session.scheduler.now());
    try {
      registerSoundfonts();
    } catch (err) {
      console.warn('Could not register soundfonts:', err);
    }
    // Load standard Strudel REPL sample libraries in the background without blocking playback
    void Promise.allSettled([
      samples(`${STRUDEL_CDN}/piano.json`, `${STRUDEL_CDN}/piano/`),
      samples(`${STRUDEL_CDN}/uzu-drumkit.json`, `${STRUDEL_CDN}/uzu-drumkit/`),
      samples(
        `${STRUDEL_CDN}/tidal-drum-machines.json`,
        `${STRUDEL_CDN}/tidal-drum-machines/machines/`,
      ),
      samples(`${STRUDEL_CDN}/vcsl.json`, `${STRUDEL_CDN}/VCSL/`),
      samples(
        `${STRUDEL_CDN}/uzu-wavetables.json`,
        `${STRUDEL_CDN}/uzu-wavetables/`,
      ),
      samples(`${STRUDEL_CDN}/mridangam.json`, `${STRUDEL_CDN}/mrid/`),
      samples('github:tidalcycles/dirt-samples'),
      aliasBank(`${STRUDEL_CDN}/tidal-drum-machines-alias.json`),
    ]);
    return session;
  },
);

void ready.catch((error: unknown) => {
  console.warn('Audio init warning:', error);
});

async function tryEvaluate(
  session: StrudelSession,
  code: string,
): Promise<boolean> {
  try {
    await evaluate(code);
    return !session.state.evalError;
  } catch {
    return false;
  }
}

async function evaluateAudio(
  pattern: string,
  sampleSources: (string | Record<string, string | string[]>)[],
) {
  const { setLoadingStatus } = useAppStore.getState();

  const pendingSources = sampleSources.filter((src) => {
    const key = typeof src === 'string' ? src : JSON.stringify(src);
    return !loadedSampleSources.has(key);
  });

  if (pendingSources.length > 0) {
    setLoadingStatus(
      pendingSources.length === 1 && typeof pendingSources[0] === 'string'
        ? `Loading ${pendingSources[0]}…`
        : 'Loading samples…',
    );
  }

  try {
    const session = await ready;

    try {
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      // Ensure AudioWorklet modules (pulse, noise, etc.) are loaded even when
      // playback starts via Spacebar or before a document mousedown event.
      if (!audioInitPromise) {
        audioInitPromise = initAudio().catch((err: unknown) => {
          audioInitPromise = null;
          console.warn('Audio worklet init warning:', err);
        });
      }
      await audioInitPromise;
    } catch {
      // Ignore AudioContext resume errors before user gesture
    }

    if (pendingSources.length > 0) {
      await Promise.allSettled(
        pendingSources.map(async (src) => {
          try {
            await samples(src);
            const key = typeof src === 'string' ? src : JSON.stringify(src);
            loadedSampleSources.add(key);
          } catch (err) {
            console.warn('Skipping sample source:', src, err);
          }
        }),
      );
    }

    if (await tryEvaluate(session, pattern)) return;

    // Graceful fallback: if one track fails, skip it and play the tracks that work
    const lines = pattern.split('\n');
    const header: string[] = [];
    const tracks: string[] = [];
    let currentTrack: string[] | null = null;
    for (const line of lines) {
      if (line.trimStart().startsWith('$:')) {
        if (currentTrack) tracks.push(currentTrack.join('\n'));
        currentTrack = [line];
      } else if (currentTrack) {
        currentTrack.push(line);
      } else {
        header.push(line);
      }
    }
    if (currentTrack) tracks.push(currentTrack.join('\n'));

    if (tracks.length > 1) {
      const working: string[] = [];
      for (const track of tracks) {
        const candidate = [...header, track].join('\n');
        if (await tryEvaluate(session, candidate)) {
          working.push(track);
        } else {
          console.warn('Skipping failing track:', track, session.state.evalError);
        }
      }
      if (working.length > 0) {
        await tryEvaluate(session, [...header, ...working].join('\n'));
        return;
      }
    }

    console.warn('Skipping failing pattern:', session.state.evalError);
  } finally {
    setLoadingStatus(null);
  }
}

type PlaybackRequest = {
  pattern: string;
  sampleSources: (string | Record<string, string | string[]>)[];
};

type PlaybackAdapter = {
  evaluate: (req: PlaybackRequest) => unknown | Promise<unknown>;
  hush: () => void;
};

function createPlaybackEngine(adapter: PlaybackAdapter) {
  let desired: PlaybackRequest | null = null;
  let appliedKey: string | null = null;
  let busy = false;
  let disposed = false;
  let stopGeneration = 0;

  const keyOf = (req: PlaybackRequest) =>
    `${req.pattern}\n__s:${JSON.stringify(req.sampleSources)}`;

  async function drain() {
    if (busy || disposed) return;
    busy = true;
    try {
      while (!disposed && desired !== null && keyOf(desired) !== appliedKey) {
        const req = desired;
        const reqKey = keyOf(req);
        const generation = stopGeneration;
        try {
          await adapter.evaluate(req);
          appliedKey = generation === stopGeneration ? reqKey : null;
        } catch (error) {
          console.warn('Audio evaluation skipped:', error);
          appliedKey = reqKey;
        }
        if (disposed || desired === null) {
          adapter.hush();
          appliedKey = null;
        }
      }
    } finally {
      busy = false;
    }
  }

  return {
    setPattern(req: PlaybackRequest | null) {
      if (disposed) return;
      desired = req;
      if (req === null) {
        stopGeneration += 1;
        appliedKey = null;
        adapter.hush();
      } else {
        void drain();
      }
    },
    dispose() {
      disposed = true;
      desired = null;
      adapter.hush();
    },
  };
}

export function useWorkflowRunner() {
  const engine = useRef<ReturnType<typeof createPlaybackEngine> | null>(null);
  const nodes = useAppStore((state) => state.nodes);
  const edges = useAppStore((state) => state.edges);
  const cpm = useAppStore((state) => state.cpm);
  const notes = useAppStore((state) => state.notes);
  const setPattern = useAppStore((state) => state.setPattern);
  const isPlaying = useAppStore((state) => state.isPlaying);
  const setLoadingStatus = useAppStore((state) => state.setLoadingStatus);

  const sampleSourcesKey = useMemo(() => {
    const seen = new Set<string>();
    const list: (string | Record<string, string | string[]>)[] = [];
    for (const node of nodes) {
      if (node.type !== 'samples-node') continue;
      const value = (node.data.source || node.data.sampleMap) as
        | string
        | Record<string, string | string[]>
        | undefined;
      if (!value) continue;
      const trimmed = typeof value === 'string' ? value.trim() : value;
      if (!trimmed) continue;
      const key = typeof trimmed === 'string' ? trimmed : JSON.stringify(trimmed);
      if (!seen.has(key)) {
        seen.add(key);
        list.push(trimmed);
      }
    }
    return JSON.stringify(list);
  }, [nodes]);

  const compiled = useMemo(() => {
    try {
      return generateOutput(nodes, edges, cpm, { notes });
    } catch (error) {
      console.warn('Pattern compile skipped:', error);
      return '';
    }
  }, [nodes, edges, cpm, notes]);

  useEffect(() => {
    const instance = createPlaybackEngine({
      evaluate: (req) => evaluateAudio(req.pattern, req.sampleSources),
      hush,
    });
    engine.current = instance;
    return () => {
      instance.dispose();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    setPattern(compiled);
  }, [compiled, setPattern]);

  useEffect(() => {
    const activePattern = compiled
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    const hasNotes = activePattern
      .replace(/setcpm\([^)]+\)/g, '')
      .replace(/await\s+samples\([^)]+\);?/g, '')
      .trim();
    if (!isPlaying || !hasNotes) {
      setLoadingStatus(null);
      engine.current?.setPattern(null);
      return;
    }
    const evalPattern = activePattern
      .split('\n')
      .filter((line) => !/^\s*await\s+samples\(/.test(line))
      .join('\n');
    const sampleSources = JSON.parse(sampleSourcesKey) as (
      | string
      | Record<string, string | string[]>
    )[];
    const timer = window.setTimeout(
      () => engine.current?.setPattern({ pattern: evalPattern, sampleSources }),
      40,
    );
    return () => window.clearTimeout(timer);
  }, [compiled, isPlaying, sampleSourcesKey, setLoadingStatus]);
}
