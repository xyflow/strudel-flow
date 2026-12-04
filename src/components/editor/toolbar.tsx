import { useState, type MouseEventHandler } from 'react';
import { Panel } from '@xyflow/react';
import logo from '@/assets/logo.svg?raw';
import {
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
import { useAppStore } from '@/store/app-store';
import { capturePatch, clearDraft, keepFlow } from '@/lib/patch';
import { captureFlowThumbnail } from '@/lib/capture-thumb';
import { markFlowKept } from '@/hooks/use-draft-state';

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
  const bpc = useAppStore((state) => state.bpc);
  const setBpc = useAppStore((state) => state.setBpc);
  const hasNodes = useAppStore((state) => state.nodes.length > 0);
  const loadingStatus = useAppStore((state) => state.loadingStatus);
  const error = useAppStore((state) => state.error);
  const setError = useAppStore((state) => state.setError);

  const [keeping, setKeeping] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const handleClear = () => {
    useAppStore.setState({
      nodes: [],
      edges: [],
      isPlaying: false,
      loadingStatus: null,
      error: null,
    });
    clearDraft();
    setClearOpen(false);
    if (flowId !== null) {
      onNavigate('/');
    }
  };

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((current) => (current === message ? null : current));
    }, 3200);
  };

  const handleKeep = async () => {
    if (keeping || !hasNodes) return;
    setKeeping(true);
    setError(null);
    try {
      const state = capturePatch();
      const nodes = useAppStore.getState().nodes;
      const thumbnail = await captureFlowThumbnail(nodes);
      const kept = await keepFlow(state, thumbnail);
      markFlowKept(kept.id);
      onNavigate(`/${kept.id}`);
      const shareUrl = `${window.location.origin}/${kept.id}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showNotice(`Shared No. ${kept.id} · Link copied`);
      } catch {
        showNotice(`Shared No. ${kept.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share flow.');
    } finally {
      setKeeping(false);
    }
  };

  const handleCopyFlowLink = async () => {
    if (flowId === null) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/${flowId}`,
      );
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
        className="m-4! flex h-12 items-center gap-2.5 sm:m-6!"
      >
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
      </Panel>

      <Panel
        position="top-center"
        style={{ transform: 'translateX(-50%)' }}
        className="m-0! mt-20! flex h-14 items-center gap-2 rounded-md border border-border/70 bg-card/95 py-1.5 pr-3 pl-1.5 sm:mt-6!"
      >
        <PlayPauseButton />
        <div className="flex items-baseline gap-1.5">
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
            className="nodrag w-12 bg-transparent text-right font-mono text-xl tabular-nums outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="text-[9px] font-medium tracking-widest text-muted-foreground">
            BPM
          </span>
        </div>
        <div className="flex items-baseline gap-1.5 border-l border-border pl-3">
          <select
            id="beats-per-cycle"
            aria-label="Beats per cycle"
            title="Beats per cycle"
            value={bpc}
            onChange={(event) => setBpc(event.target.value)}
            className="nodrag h-9 w-12 cursor-pointer rounded-md bg-card text-center font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {Array.from({ length: 16 }, (_, index) => index + 1).map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ),
            )}
          </select>
          <label
            htmlFor="beats-per-cycle"
            className="cursor-pointer text-[9px] leading-tight text-muted-foreground"
            title="Beats per cycle"
          >
            B/C
          </label>
        </div>
      </Panel>

      {loadingStatus && !error && (
        <Panel
          position="top-center"
          style={{ transform: 'translateX(-50%)' }}
          className="m-0! mt-36! flex items-center gap-2 rounded-md border border-border/70 bg-card/95 px-3 py-2 font-mono text-xs text-muted-foreground shadow-sm sm:mt-24!"
          role="status"
        >
          <Loader2 className="size-3.5 animate-spin text-primary" />
          <span>{loadingStatus}</span>
        </Panel>
      )}

      {notice && !loadingStatus && !error && (
        <Panel
          position="top-center"
          style={{ transform: 'translateX(-50%)' }}
          className="m-0! mt-36! flex items-center gap-2 rounded-md border border-primary/40 bg-card/95 px-3 py-2 font-mono text-xs text-foreground shadow-sm sm:mt-24!"
          role="status"
        >
          <Check className="size-3.5 text-primary" />
          <span>{notice}</span>
        </Panel>
      )}

      {error && (
        <Panel
          position="top-center"
          style={{ transform: 'translateX(-50%)' }}
          className="m-0! mt-36! flex max-w-[min(420px,90vw)] items-start gap-3 rounded-md border border-destructive/40 bg-card p-3 text-xs sm:mt-24!"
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

      <Panel
        position="top-right"
        className="m-4! flex items-center gap-2 sm:m-6!"
      >
        <div className="flex items-center gap-1 rounded-md border border-border/60 bg-card p-1">
          {flowId !== null && (
            <button
              type="button"
              onClick={handleCopyFlowLink}
              title="Copy share link"
              className="nodrag inline-flex h-8 items-center gap-1.5 rounded-md border border-border/60 bg-background/60 px-2.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <span>No. {flowId.toLocaleString()}</span>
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
            title="Share flow and copy link"
            className="nodrag inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {keeping ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Share2 className="size-3.5" />
            )}
            <span>Share</span>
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

        <div className="flex items-center gap-1 rounded-md border border-border/60 bg-card p-1">
          <ControlButton
            title="Add node"
            onClick={onAddNode}
            className="nokey nodrag nopan rounded-full"
          >
            <Plus className="size-4" aria-hidden="true" />
          </ControlButton>

          <Popover open={clearOpen} onOpenChange={setClearOpen}>
            <PopoverTrigger asChild>
              <ControlButton
                title="Start over"
                disabled={!hasNodes}
                className="disabled:cursor-not-allowed disabled:opacity-35"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
              </ControlButton>
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="end"
              sideOffset={12}
              className="w-52 rounded-lg p-3 shadow-lg"
            >
              <p className="text-xs font-medium text-foreground">
                Start over?
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Clears the canvas. You can undo with ⌘Z.
              </p>
              <div className="mt-3 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setClearOpen(false)}
                  className="h-7 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="h-7 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  Start over
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </Panel>
    </>
  );
}
