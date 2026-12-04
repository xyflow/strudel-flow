import { useEffect, useMemo, useRef } from 'react';
import { useAppStore } from '@/store/app-store';
import { generateOutput, setSchedulerNow } from '@/lib/strudel/compiler';
import {
  Pattern,
  aliasBank,
  initStrudel,
  evaluate,
  hush,
  samples,
  type StrudelSession,
} from '@strudel/web';
import { registerSoundfonts } from '@strudel/soundfonts';

Pattern.prototype._scope = function ({ id = 1 } = {}) {
  return this.analyze(id);
};
Pattern.prototype._tscope = Pattern.prototype._scope;

const STRUDEL_CDN = 'https://strudel.b-cdn.net';
const loadedSampleSources = new Set<string>();

let prebakeDone = false;
const ready: Promise<StrudelSession> = initStrudel({
  prebake: async () => {
    await Promise.allSettled([
      registerSoundfonts(),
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
    prebakeDone = true;
  },
}).then((session: StrudelSession) => {
  setSchedulerNow(() => session.scheduler.now());
  return session;
});

void ready.catch((error: unknown) => {
  useAppStore
    .getState()
    .setError(
      error instanceof Error ? error.message : 'Audio could not start.',
    );
});

async function evaluateAudio(
  pattern: string,
  sampleSources: (string | Record<string, string | string[]>)[],
) {
  const { setLoadingStatus } = useAppStore.getState();

  const pendingSources = sampleSources.filter((src) => {
    const key = typeof src === 'string' ? src : JSON.stringify(src);
    return !loadedSampleSources.has(key);
  });

  if (!prebakeDone) {
    setLoadingStatus('Loading sound library…');
  } else if (pendingSources.length > 0) {
    setLoadingStatus('Loading samples…');
  }

  try {
    const session = await ready;

    if (pendingSources.length > 0) {
      setLoadingStatus(
        pendingSources.length === 1 && typeof pendingSources[0] === 'string'
          ? `Loading ${pendingSources[0]}…`
          : 'Loading samples…',
      );
      await Promise.all(
        pendingSources.map(async (src) => {
          await samples(src);
          const key = typeof src === 'string' ? src : JSON.stringify(src);
          loadedSampleSources.add(key);
        }),
      );
    }

    await evaluate(pattern);
    if (session.state.evalError) throw session.state.evalError;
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
  onError: (error: unknown) => void;
};

function createPlaybackEngine(adapter: PlaybackAdapter) {
  let desired: PlaybackRequest | null = null;
  let appliedKey: string | null = null;
  let busy = false;
  let disposed = false;
  let revision = 0;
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
        const startedAt = revision;
        const generation = stopGeneration;
        try {
          await adapter.evaluate(req);
          appliedKey = generation === stopGeneration ? reqKey : null;
        } catch (error) {
          if (startedAt === revision && !disposed) {
            desired = null;
            if (appliedKey === null) {
              adapter.hush();
              adapter.onError(error);
            }
          }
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
      revision += 1;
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
  const bpc = useAppStore((state) => state.bpc);
  const setPattern = useAppStore((state) => state.setPattern);
  const isPlaying = useAppStore((state) => state.isPlaying);
  const setError = useAppStore((state) => state.setError);
  const setLoadingStatus = useAppStore((state) => state.setLoadingStatus);

  const sampleSources = useMemo(() => {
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
    return list;
  }, [nodes]);

  const compiled = useMemo(() => {
    try {
      return { pattern: generateOutput(nodes, edges, cpm, bpc), error: null };
    } catch (error) {
      return {
        pattern: '',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [nodes, edges, cpm, bpc]);

  useEffect(() => {
    const instance = createPlaybackEngine({
      evaluate: (req) => evaluateAudio(req.pattern, req.sampleSources),
      hush,
      onError: (error) =>
        setError(error instanceof Error ? error.message : String(error)),
    });
    engine.current = instance;
    return () => {
      instance.dispose();
      engine.current = null;
    };
  }, [setError]);

  useEffect(() => {
    setPattern(compiled.pattern);
    if (compiled.error) setError(compiled.error);
  }, [compiled, setPattern, setError]);

  useEffect(() => {
    const activePattern = compiled.pattern
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    const hasNotes = activePattern
      .replace(/setcpm\([^)]+\)/g, '')
      .replace(/await\s+samples\([^)]+\);?/g, '')
      .trim();
    if (!isPlaying || !hasNotes || compiled.error) {
      setLoadingStatus(null);
      engine.current?.setPattern(null);
      return;
    }
    // Strip top-level `await samples(...)` from the evaluated code because
    // evaluateAudio() already awaits & caches them once before evaluate().
    const evalPattern = activePattern
      .split('\n')
      .filter((line) => !/^\s*await\s+samples\(/.test(line))
      .join('\n');
    const timer = window.setTimeout(
      () => engine.current?.setPattern({ pattern: evalPattern, sampleSources }),
      40,
    );
    return () => window.clearTimeout(timer);
  }, [compiled.pattern, compiled.error, isPlaying, sampleSources, setLoadingStatus]);
}
