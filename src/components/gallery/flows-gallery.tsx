import { useEffect, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import logo from '@/assets/logo.svg?raw';
import {
  fetchFlows,
  getKeptIds,
  loadDraft,
  resetCanvas,
  type KeptFlowItem,
} from '@/lib/patch';

function formatFlowTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const time = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86_400_000,
  );
  if (diffDays === 0) return `Today, ${time}`;
  if (diffDays === 1) return `Yesterday, ${time}`;
  const day = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
  return `${day}, ${time}`;
}

export function FlowsGallery({
  mode,
  onNavigate,
}: {
  mode: 'all' | 'yours';
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<KeptFlowItem[]>([]);
  const [total, setTotal] = useState(0);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasDraft = Boolean(loadDraft()?.nodes.length);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setItems([]);
    setNextBefore(null);

    const request =
      mode === 'yours'
        ? (() => {
            const ids = getKeptIds();
            if (ids.length === 0) {
              return Promise.resolve({ items: [], total: 0, nextBefore: null });
            }
            return fetchFlows({ ids, limit: 48 });
          })()
        : fetchFlows({ limit: 24 });

    request
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setTotal(data.total);
        setNextBefore(data.nextBefore);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load flows.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode]);

  const handleLoadOlder = async () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await fetchFlows({ before: nextBefore, limit: 24 });
      setItems((prev) => [...prev, ...data.items]);
      setNextBefore(data.nextBefore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more flows.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleNewFlow = () => {
    resetCanvas();
    onNavigate('/');
  };

  return (
    <div className="h-screen w-full overflow-y-auto bg-background text-foreground">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-6 py-8 sm:px-10 sm:py-12">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              aria-label="Back to Strudel Flow editor"
              className="rounded-lg transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <span
                aria-hidden="true"
                className="block size-9 text-foreground"
                dangerouslySetInnerHTML={{ __html: logo }}
              />
            </button>
            <div>
              <h1 className="text-base font-semibold tracking-tight">
                Strudel Flow
              </h1>
              <p className="font-mono text-xs text-muted-foreground">
                {mode === 'all'
                  ? loading
                    ? 'Loading flows…'
                    : `${total.toLocaleString()} ${total === 1 ? 'flow' : 'flows'} kept.`
                  : `${items.length} kept on this browser.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav
              aria-label="Gallery views"
              className="flex rounded-md border border-border/70 bg-card p-0.5"
            >
              <button
                type="button"
                aria-current={mode === 'all' ? 'page' : undefined}
                onClick={() => onNavigate('/all')}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                  mode === 'all'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All flows
              </button>
              <button
                type="button"
                aria-current={mode === 'yours' ? 'page' : undefined}
                onClick={() => onNavigate('/yours')}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                  mode === 'yours'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Yours
              </button>
            </nav>

            {hasDraft && (
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border/70 bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                <ArrowLeft className="size-3.5" />
                Resume
              </button>
            )}

            <button
              type="button"
              onClick={handleNewFlow}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Plus className="size-3.5" />
              New flow
            </button>
          </div>
        </header>

        <main className="flex-1 py-8">
          {error && (
            <div
              role="alert"
              className="mb-6 rounded-lg border border-destructive/40 bg-card p-4 text-xs text-muted-foreground"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }, (_, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="aspect-[16/10] animate-pulse rounded-lg border border-border/60 bg-muted/40" />
                  <div className="h-3.5 w-20 animate-pulse rounded bg-muted/50" />
                  <div className="h-3 w-28 animate-pulse rounded bg-muted/35" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-20 text-center">
              <p className="text-sm font-medium">
                {mode === 'yours'
                  ? 'No kept flows on this browser yet.'
                  : 'No flows kept yet.'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Build a patch in the editor and click Keep to save it here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Open editor
              </button>
            </div>
          ) : (
            <>
              <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {items.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`/${item.id}`}
                      onClick={(event) => {
                        if (
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey ||
                          event.button !== 0
                        )
                          return;
                        event.preventDefault();
                        onNavigate(`/${item.id}`);
                      }}
                      className="group block focus-visible:outline-none"
                    >
                      <div className="aspect-[16/10] overflow-hidden rounded-lg border border-border/70 bg-card transition-colors group-hover:border-primary/60 group-focus-visible:ring-2 group-focus-visible:ring-ring">
                        {item.thumb_url ? (
                          <img
                            src={item.thumb_url}
                            alt={`Flow No. ${item.id}`}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center bg-muted/30 font-mono text-xs text-muted-foreground">
                            No. {item.id}
                          </div>
                        )}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-foreground group-hover:text-primary">
                          No. {item.id.toLocaleString()}
                        </span>
                        <time
                          dateTime={item.created_at}
                          className="font-mono text-[11px] text-muted-foreground"
                        >
                          {formatFlowTime(item.created_at)}
                        </time>
                      </div>
                      {item.summary && (
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {item.summary}
                        </p>
                      )}
                    </a>
                  </li>
                ))}
              </ul>

              {mode === 'all' && nextBefore !== null && (
                <div className="mt-10 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={handleLoadOlder}
                    className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-4 font-mono text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    {loadingMore ? 'Loading…' : '← Older'}
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
