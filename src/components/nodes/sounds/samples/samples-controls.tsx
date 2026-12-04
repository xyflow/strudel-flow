import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Search, X } from 'lucide-react';
import { samples } from '@strudel/web';
import { useAppStore } from '@/store/app-store';
import { cn } from '@/lib/utils';

type SampleEntry = {
  name: string;
  count: number;
};

export type SamplesData = {
  source?: string;
  sampleMap?: Record<string, string | string[]>;
  selected?: string;
};

function resolveManifestUrls(raw: string): string[] {
  let source = raw.trim();
  if (!source) return [];
  if (source.startsWith('bubo:')) {
    const [, name] = source.split(':');
    source = `github:Bubobubobubobubo/dough-${name}`;
  }
  if (source.startsWith('github:')) {
    const rest = source.slice('github:'.length).replace(/\/+$/, '');
    const parts = rest.split('/').filter(Boolean);
    if (parts.length < 2) return [];
    if (parts.length === 2) {
      return [
        `https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/main/strudel.json`,
        `https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/master/strudel.json`,
      ];
    }
    return [`https://raw.githubusercontent.com/${parts.join('/')}/strudel.json`];
  }
  if (/^https?:\/\//i.test(source)) {
    return source.endsWith('.json')
      ? [source]
      : [source, `${source.replace(/\/+$/, '')}/strudel.json`];
  }
  return [];
}

function parseManifestEntries(json: unknown): SampleEntry[] {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
  return Object.entries(json as Record<string, unknown>)
    .filter(([key]) => !key.startsWith('_'))
    .map(([name, value]) => ({
      name,
      count: Array.isArray(value)
        ? value.length
        : value && typeof value === 'object'
          ? Object.keys(value as Record<string, unknown>).length
          : 1,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function SamplesControls({
  values,
  onChange,
  isMuted,
}: {
  values: SamplesData;
  onChange: (updates: Partial<SamplesData>) => void;
  isMuted?: boolean;
}) {
  const [entries, setEntries] = useState<SampleEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const source = values.source ?? '';
  const selected = values.selected ?? '';

  const sourceKind = values.sampleMap
    ? 'MAP'
    : source.startsWith('github:')
      ? 'GH'
      : source.startsWith('http')
        ? 'URL'
        : 'SRC';

  useEffect(() => {
    if (values.sampleMap) {
      setEntries(parseManifestEntries(values.sampleMap));
      setLoading(false);
      setError(null);
      return;
    }

    const trimmed = source.trim();
    const urls = resolveManifestUrls(trimmed);
    if (!trimmed || urls.length === 0) {
      setEntries([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        let json: unknown = null;
        let fetchedUrl: string | null = null;
        for (const url of urls) {
          const res = await fetch(url);
          if (res.ok) {
            json = await res.json();
            fetchedUrl = url;
            break;
          }
        }
        if (!fetchedUrl || !json) {
          throw new Error('Could not find strudel.json for this pack.');
        }

        // Register in Strudel's soundMap so both this node and Sound nodes can play them
        await samples(fetchedUrl);

        if (cancelled) return;
        const parsed = parseManifestEntries(json);
        setEntries(parsed);
        if (parsed.length === 0) {
          setError('No samples found in pack.');
        }
      } catch {
        if (!cancelled) {
          setEntries([]);
          setError('Could not load sample pack.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, values.sampleMap, reloadTick]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((item) => item.name.toLowerCase().includes(q));
  }, [entries, filter]);

  const handleSelect = (name: string) => {
    const next = selected === name ? '' : name;
    onChange({ selected: next });
    if (next && !isMuted) {
      useAppStore.getState().ensurePlaying();
    }
  };

  return (
    <div className="nodrag flex w-72 flex-col gap-2 px-3 pt-0.5 pb-3 font-mono text-xs">
      {!values.sampleMap ? (
        <>
          <div className="flex items-center overflow-hidden rounded-md border border-border/70 bg-muted/35 focus-within:border-primary/50">
            <span className="border-r border-border/60 bg-muted/70 px-2 py-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground">
              {sourceKind}
            </span>
            <input
              aria-label="Sample library"
              placeholder="github:eddyflux/crate"
              className="nodrag nopan h-8 min-w-0 flex-1 bg-transparent px-2 text-foreground outline-none placeholder:text-muted-foreground/60"
              value={source}
              onChange={(event) => onChange({ source: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  setReloadTick((n) => n + 1);
                }
              }}
            />
            {loading && (
              <span className="pr-2 text-muted-foreground" aria-label="Loading samples">
                <Loader2 className="size-3.5 animate-spin" />
              </span>
            )}
          </div>

          {loading && entries.length === 0 && (
            <div className="flex items-center gap-1.5 px-0.5 text-[11px] text-muted-foreground">
              <Loader2 className="size-3 animate-spin" />
              <span>Loading sample pack…</span>
            </div>
          )}

          {error && !loading && (
            <p className="px-0.5 text-[11px] text-muted-foreground">{error}</p>
          )}

          {entries.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5 text-[10px] text-muted-foreground">
                <span>
                  {entries.length} {entries.length === 1 ? 'sound' : 'sounds'}
                </span>
                {selected && (
                  <button
                    type="button"
                    onClick={() => onChange({ selected: '' })}
                    className="inline-flex items-center gap-0.5 text-primary hover:underline"
                  >
                    <span>{selected}</span>
                    <X className="size-2.5" />
                  </button>
                )}
              </div>

              {entries.length > 12 && (
                <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/60 px-2">
                  <Search className="size-3 shrink-0 text-muted-foreground" />
                  <input
                    type="text"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                    placeholder="Filter sounds…"
                    aria-label="Filter loaded samples"
                    className="nodrag nopan h-7 min-w-0 flex-1 bg-transparent text-[11px] text-foreground outline-none placeholder:text-muted-foreground/60"
                  />
                  {filter && (
                    <button
                      type="button"
                      aria-label="Clear filter"
                      onClick={() => setFilter('')}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              )}

              <div className="nowheel flex max-h-40 flex-wrap gap-1 overflow-y-auto pr-0.5">
                {filtered.map((entry) => {
                  const active = selected === entry.name;
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelect(entry.name)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors',
                        active
                          ? 'border-primary/60 bg-primary/15 text-primary'
                          : 'border-border/60 bg-muted/40 text-foreground/85 hover:border-primary/40 hover:bg-muted',
                      )}
                    >
                      {active && <Check className="size-2.5 shrink-0" />}
                      <span>{entry.name}</span>
                      {entry.count > 1 && (
                        <span className="text-[9px] text-muted-foreground">
                          {entry.count}
                        </span>
                      )}
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <span className="py-2 text-[11px] text-muted-foreground">
                    No match for “{filter}”
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1">
            {entries.map((entry) => {
              const active = selected === entry.name;
              return (
                <button
                  key={entry.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelect(entry.name)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors',
                    active
                      ? 'border-primary/60 bg-primary/15 text-primary'
                      : 'border-border/60 bg-muted/40 text-foreground/85 hover:border-primary/40 hover:bg-muted',
                  )}
                >
                  {active && <Check className="size-2.5 shrink-0" />}
                  <span>{entry.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
