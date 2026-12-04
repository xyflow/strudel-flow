import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Pencil, Plus, X } from 'lucide-react';
import logo from '@/assets/logo.svg?raw';
import {
  fetchFlows,
  getEditToken,
  getKeptIds,
  loadDraft,
  renameFlow,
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
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draftName, setDraftName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [savingRename, setSavingRename] = useState(false);
  const hasDraft = Boolean(loadDraft()?.nodes.length);

  const handleSaveRename = async (id: number) => {
    if (savingRename) return;
    setSavingRename(true);
    setRenameError(null);
    try {
      const saved = await renameFlow(id, draftName);
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, name: saved } : item)),
      );
      setEditingId(null);
    } catch (err) {
      setRenameError(
        err instanceof Error ? err.message : 'Could not rename flow.',
      );
    } finally {
      setSavingRename(false);
    }
  };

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
      <div className="flex min-h-full w-full flex-col p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-4">
          <div className="flex h-12 items-center">
            <a
              href="/"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.button !== 0) return;
                event.preventDefault();
                onNavigate('/');
              }}
              aria-label="Strudel Flow"
              className="rounded-lg transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <span
                aria-hidden="true"
                className="block size-10 text-foreground"
                dangerouslySetInnerHTML={{ __html: logo }}
              />
            </a>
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
                Gallery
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
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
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
                  ? 'No shared flows on this browser yet.'
                  : 'No flows shared yet.'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Build a patch in the editor and click Share to publish it here.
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
              <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {items.map((item) => (
                  <li key={item.id} className="group">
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
                      className="block focus-visible:outline-none"
                    >
                      <div className="aspect-[16/10] overflow-hidden rounded-lg border border-border/70 bg-card transition-colors group-hover:border-primary/60 group-focus-visible:ring-2 group-focus-visible:ring-ring">
                        {item.thumb_url ? (
                          <img
                            src={item.thumb_url}
                            alt={item.name || `Flow No. ${item.id}`}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center bg-muted/30 font-mono text-xs text-muted-foreground">
                            No. {item.id}
                          </div>
                        )}
                      </div>
                    </a>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      {editingId === item.id ? (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void handleSaveRename(item.id);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-1"
                        >
                          <input
                            type="text"
                            autoFocus
                            maxLength={48}
                            value={draftName}
                            onChange={(event) => {
                              setDraftName(event.target.value);
                              if (renameError) setRenameError(null);
                            }}
                            placeholder={`No. ${item.id}`}
                            aria-label={`Rename flow ${item.id}`}
                            className="h-6 min-w-0 flex-1 rounded border border-primary/50 bg-background px-1.5 text-xs text-foreground outline-none"
                          />
                          <button
                            type="submit"
                            disabled={savingRename}
                            aria-label="Save name"
                            className="grid size-6 shrink-0 place-items-center rounded bg-primary text-primary-foreground"
                          >
                            <Check className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setRenameError(null);
                            }}
                            aria-label="Cancel rename"
                            className="grid size-6 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"
                          >
                            <X className="size-3" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <div className="flex min-w-0 items-center gap-1">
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
                              className="truncate text-xs font-medium text-foreground hover:text-primary"
                            >
                              {item.name || (
                                <span className="font-mono">
                                  No. {item.id.toLocaleString()}
                                </span>
                              )}
                            </a>
                            {getEditToken(item.id) && (
                              <button
                                type="button"
                                aria-label={`Rename flow ${item.id}`}
                                title="Rename"
                                onClick={() => {
                                  setEditingId(item.id);
                                  setDraftName(item.name || '');
                                  setRenameError(null);
                                }}
                                className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground"
                              >
                                <Pencil className="size-2.5" />
                              </button>
                            )}
                          </div>
                          <time
                            dateTime={item.created_at}
                            className="shrink-0 font-mono text-[11px] text-muted-foreground"
                          >
                            {formatFlowTime(item.created_at)}
                          </time>
                        </>
                      )}
                    </div>
                    {editingId === item.id && renameError && (
                      <p role="alert" className="mt-1 text-[11px] text-destructive">
                        {renameError}
                      </p>
                    )}
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {item.name && (
                        <span className="mr-1.5 font-mono">
                          No. {item.id.toLocaleString()} ·
                        </span>
                      )}
                      {item.summary}
                    </p>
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
