import { useEffect, useState } from 'react';
import { soundMap } from '@strudel/web';

export function SamplesControls({
  values,
  onChange,
}: {
  values: {
    source?: string;
    sampleMap?: Record<string, string | string[]>;
  };
  onChange: (
    updates: Partial<{
      source?: string;
      sampleMap?: Record<string, string | string[]>;
    }>,
  ) => void;
}) {
  const [loadedBanks, setLoadedBanks] = useState<string[]>([]);
  const source = values.source ?? '';
  const sourceKind = values.sampleMap
    ? 'MAP'
    : source.startsWith('github:')
      ? 'GH'
      : source.startsWith('http')
        ? 'URL'
        : 'SRC';

  useEffect(() => {
    const repoBank = source.startsWith('github:')
      ? source.split('/').pop()?.replace(/[#?].*$/, '')
      : undefined;
    return soundMap.subscribe((sounds) => {
      const keys = Object.keys(sounds);
      if (repoBank) {
        const prefix = `${repoBank}_`;
        const matched = keys
          .filter((key) => key.startsWith(prefix))
          .map((key) => key.slice(prefix.length))
          .sort();
        setLoadedBanks(matched.slice(0, 12));
      } else {
        setLoadedBanks([]);
      }
    });
  }, [source]);

  return (
    <div className="nodrag flex w-68 flex-col gap-2 px-3 pt-0.5 pb-3 font-mono text-xs">
      {!values.sampleMap ? (
        <>
          <div className="flex items-center overflow-hidden rounded-md border border-border/70 bg-muted/35 focus-within:border-primary/50">
            <span className="border-r border-border/60 bg-muted/70 px-2 py-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground">
              {sourceKind}
            </span>
            <input
              aria-label="Sample library"
              placeholder="github:user/repo"
              className="nodrag nopan h-8 min-w-0 flex-1 bg-transparent px-2 text-foreground outline-none placeholder:text-muted-foreground/60"
              value={source}
              onChange={(event) => onChange({ source: event.target.value })}
            />
          </div>
          {loadedBanks.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {loadedBanks.map((name) => (
                <span
                  key={name}
                  className="rounded border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                >
                  {name}
                </span>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          {Object.entries(values.sampleMap).map(([name, urls]) => (
            <div
              key={name}
              className="flex flex-col gap-1 rounded-md border border-border/60 bg-muted/30 p-2"
            >
              <span className="text-[10px] font-semibold text-muted-foreground">
                {name}
              </span>
              <textarea
                aria-label={`Sample ${name}`}
                rows={Array.isArray(urls) ? Math.min(4, urls.length) : 1}
                className="nodrag nopan w-full resize-none rounded border border-border/60 bg-background/70 px-2 py-1 text-[11px] text-foreground outline-none"
                value={Array.isArray(urls) ? urls.join('\n') : urls}
                onChange={(event) =>
                  onChange({
                    sampleMap: {
                      ...values.sampleMap,
                      [name]: Array.isArray(urls)
                        ? event.target.value.split('\n')
                        : event.target.value,
                    },
                  })
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
