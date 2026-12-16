import { useEffect, useState, type MouseEventHandler } from 'react';
import { Panel } from '@xyflow/react';
import logo from '@/assets/logo.svg?raw';
import {
  Bookmark,
  Check,
  Code2,
  Copy,
  LayoutGrid,
  Loader2,
  Plus,
  RotateCcw,
  Share2,
  X,
} from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ControlButton } from './control-button';
import { AppearancePopover } from './appearance-popover';
import { AppInfoPopover } from './app-info-popover';
import { PatternPanel } from './pattern-panel';
import { PlayPauseButton } from './play-pause-button';
import { ZoomSlider } from './zoom-slider';
import { FlowNotes } from './flow-notes';
import { useAppStore } from '@/store/app-store';
import { capturePatch, clearDraft, keepFlow } from '@/lib/patch';
import { captureFlowThumbnail } from '@/lib/capture-thumb';
import { hasProfanity } from '@/lib/profanity';
import { appPath, appUrl } from '@/lib/routes';
import { markFlowKept } from '@/hooks/use-draft-state';

type SharedBanner = {
  id: number;
  url: string;
  title: string;
  copied: boolean;
};

function canNativeShare(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

export function EditorToolbar({
  flowId,
  onNavigate,
  onAddNode,
}: {
  flowId: number | null;
  onNavigate: (path: string) => void;
  onAddNode: MouseEventHandler<HTMLButtonElement>;
}) {
  const cpm = useAppStore((state) => state.cpm);
  const setCpm = useAppStore((state) => state.setCpm);
  const hasNodes = useAppStore((state) => state.nodes.length > 0);
  const loadingStatus = useAppStore((state) => state.loadingStatus);
  const error = useAppStore((state) => state.error);
  const setError = useAppStore((state) => state.setError);

  const [keeping, setKeeping] = useState(false);
  const [shared, setShared] = useState<SharedBanner | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!shared) return;
    const timeout = window.setTimeout(() => setShared(null), 8000);
    return () => window.clearTimeout(timeout);
  }, [shared]);

  const handleClear = () => {
    useAppStore.setState({
      nodes: [],
      edges: [],
      notes: '',
      isPlaying: false,
      loadingStatus: null,
      error: null,
    });
    clearDraft();
    setShared(null);
    if (flowId !== null) {
      onNavigate('/');
    }
  };

  const handleKeep = async () => {
    if (keeping || !hasNodes) return;
    useAppStore.setState({ isPlaying: false });
    const state = capturePatch();
    if (state.notes && hasProfanity(state.notes)) {
      setError('Keep it PG!');
      return;
    }
    setKeeping(true);
    setError(null);
    try {
      const nodes = useAppStore.getState().nodes;
      const thumbnail = await captureFlowThumbnail(nodes);
      const kept = await keepFlow(state, thumbnail);
      markFlowKept(kept.id);
      onNavigate(`/${kept.id}`);
      const url = appUrl(`/${kept.id}`);
      const title = kept.summary
        ? `Strudel Flow No. ${kept.id} — ${kept.summary}`
        : `Strudel Flow No. ${kept.id}`;
      let copied = false;
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        // iOS Safari may block async clipboard writes after network calls;
        // the interactive banner below offers fresh-gesture Copy & Share buttons.
      }
      setShared({ id: kept.id, url, title, copied });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not keep flow.');
    } finally {
      setKeeping(false);
    }
  };

  const handleNativeShare = async (title: string, url: string) => {
    try {
      await navigator.share({ title, url });
      setShared(null);
    } catch {
      // User dismissed or share unavailable
    }
  };

  const handleCopyShared = async () => {
    if (!shared) return;
    try {
      await navigator.clipboard.writeText(shared.url);
      setShared((prev) => (prev ? { ...prev, copied: true } : null));
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyFlowLink = async () => {
    if (flowId === null) return;
    const url = appUrl(`/${flowId}`);
    if (canNativeShare()) {
      try {
        await navigator.share({
          title: `Strudel Flow No. ${flowId}`,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <>
      <Panel
        position="top-left"
        className="m-3! flex h-11 items-center gap-2 sm:m-6! sm:h-14"
      >
        <a
          href={appPath('/')}
          title="Start over"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.button !== 0) return;
            event.preventDefault();
            handleClear();
          }}
          aria-label="Strudel Flow — Start over"
          className="rounded-lg transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <span
            aria-hidden="true"
            className="block size-11 text-foreground sm:size-14"
            dangerouslySetInnerHTML={{ __html: logo }}
          />
        </a>
      </Panel>

      <Panel
        position="top-center"
        style={{ transform: 'translateX(-50%)' }}
        className="m-0! mt-16! flex items-center gap-1.5 rounded-md border border-border/60 bg-card/95 p-0.5 pr-2.5 sm:mt-6! sm:h-14 sm:gap-2 sm:py-1.5 sm:pr-3 sm:pl-1.5"
      >
        <PlayPauseButton />
        <div className="flex items-baseline gap-1 sm:gap-1.5">
          <input
            type="number"
            aria-label="Tempo in beats per minute"
            title="Tempo"
            min={1}
            max={1000}
            value={cpm}
            onChange={(event) => {
              const value = event.target.valueAsNumber;
              if (Number.isFinite(value))
                setCpm(String(Math.min(200, Math.max(1, value))));
            }}
            className="nodrag w-10 bg-transparent text-right font-mono text-base tabular-nums outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-ring [appearance:textfield] sm:w-12 sm:text-xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="text-[9px] font-medium tracking-widest text-muted-foreground">
            BPM
          </span>
        </div>
      </Panel>

      {loadingStatus && !error && (
        <Panel
          position="top-center"
          style={{ transform: 'translateX(-50%)' }}
          className="m-0! mt-32! flex items-center gap-2 rounded-md border border-border/70 bg-card/95 px-3 py-2 font-mono text-xs text-muted-foreground shadow-sm sm:mt-24!"
          role="status"
        >
          <Loader2 className="size-3.5 animate-spin text-primary" />
          <span>{loadingStatus}</span>
        </Panel>
      )}

      {shared && !loadingStatus && !error && (
        <Panel
          position="top-center"
          style={{ transform: 'translateX(-50%)' }}
          className="nodrag nopan m-0! mt-32! flex max-w-[calc(100vw-24px)] items-center gap-2 rounded-md border border-primary/40 bg-card/95 py-1.5 pr-2 pl-3 font-mono text-xs text-foreground shadow-md sm:mt-24!"
          role="status"
        >
          <Check className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">
            No. {shared.id.toLocaleString()}
            {shared.copied ? ' · Copied' : ''}
          </span>
          <button
            type="button"
            onClick={handleCopyShared}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-border/70 bg-background/70 px-2 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50"
          >
            <Copy className="size-3" />
            <span>{shared.copied ? 'Copy' : 'Copy link'}</span>
          </button>
          {canNativeShare() && (
            <button
              type="button"
              onClick={() => handleNativeShare(shared.title, shared.url)}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded bg-primary px-2 text-[11px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Share2 className="size-3" />
              <span>Send</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setShared(null)}
            className="grid size-6 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </Panel>
      )}

      {error && (
        <Panel
          position="top-center"
          style={{ transform: 'translateX(-50%)' }}
          className="m-0! mt-32! flex max-w-[min(420px,90vw)] items-start gap-3 rounded-md border border-destructive/40 bg-card p-3 text-xs sm:mt-24!"
          role="alert"
        >
          <span>{error}</span>
          <button
            aria-label="Dismiss error"
            onClick={() => setError(null)}
          >
            <X className="size-4" />
          </button>
        </Panel>
      )}

      <ZoomSlider position="bottom-left" />
      <FlowNotes />

      <Panel
        position="top-right"
        className="m-3! flex items-center gap-1.5 sm:m-6! sm:gap-2"
      >
        <div className="flex items-center gap-0.5 rounded-md border border-border/60 bg-card p-0.5 sm:gap-1 sm:p-1">
          {flowId !== null && (
            <button
              type="button"
              onClick={handleCopyFlowLink}
              title="Copy or share link"
              className="nodrag inline-flex h-8 items-center gap-1 rounded-md border border-border/60 bg-background/60 px-2 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground sm:gap-1.5 sm:px-2.5 sm:text-xs"
            >
              <span>
                <span className="hidden sm:inline">No. </span>
                <span className="sm:hidden">#</span>
                {flowId.toLocaleString()}
              </span>
              {copiedId ? (
                <Check className="size-3 text-primary" />
              ) : (
                <Copy className="size-3" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleKeep}
            disabled={!hasNodes || keeping}
            aria-label="Keep flow"
            title="Keep flow and copy link"
            className="nodrag inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 sm:px-2.5"
          >
            {keeping ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Bookmark className="size-3.5" />
            )}
            <span className="hidden sm:inline">Keep</span>
          </button>

          <ControlButton
            title="Gallery"
            onClick={() => onNavigate('/all')}
          >
            <LayoutGrid className="size-4" aria-hidden="true" />
          </ControlButton>

          <Popover>
            <PopoverTrigger asChild>
              <ControlButton title="Pattern code">
                <Code2 className="size-4" />
              </ControlButton>
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="end"
              sideOffset={12}
              className="nowheel w-[min(560px,calc(100vw-24px))] overflow-hidden rounded-lg p-0 shadow-lg"
            >
              <PatternPanel />
            </PopoverContent>
          </Popover>

          <AppearancePopover />
          <AppInfoPopover />
        </div>

        <div className="flex items-center gap-0.5 rounded-md border border-border/60 bg-card p-0.5 sm:gap-1 sm:p-1">
          <ControlButton
            title="Add node"
            onClick={onAddNode}
            className="nokey nodrag nopan rounded-full"
          >
            <Plus className="size-4" aria-hidden="true" />
          </ControlButton>

          <ControlButton
            title="Start over"
            disabled={!hasNodes}
            onClick={handleClear}
            className="disabled:cursor-not-allowed disabled:opacity-35"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </ControlButton>
        </div>
      </Panel>
    </>
  );
}
