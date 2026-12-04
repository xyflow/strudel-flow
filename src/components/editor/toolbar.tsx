import { useState, type MouseEventHandler } from 'react';
import { Panel } from '@xyflow/react';
import logo from '@/assets/logo.svg?raw';
import {
  Check,
  Code2,
  Copy,
  LayoutGrid,
  Loader2,
  Pencil,
  Plus,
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
import { capturePatch, getEditToken, keepFlow, renameFlow } from '@/lib/patch';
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
  const error = useAppStore((state) => state.error);
  const setError = useAppStore((state) => state.setError);

  const [renameOpen, setRenameOpen] = useState(false);
  const [flowName, setFlowName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const canRename = flowId !== null && Boolean(getEditToken(flowId));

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

  const handleRename = async () => {
    if (flowId === null || renaming) return;
    setRenaming(true);
    setRenameError(null);
    try {
      const saved = await renameFlow(flowId, flowName);
      setRenameOpen(false);
      showNotice(saved ? `Named “${saved}”` : `Cleared name`);
    } catch (err) {
      setRenameError(
        err instanceof Error ? err.message : 'Could not rename flow.',
      );
    } finally {
      setRenaming(false);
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

      {notice && !error && (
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
        className="m-4! flex items-center gap-1 rounded-md border border-border/60 bg-card p-1 sm:m-6!"
      >
        {flowId !== null && (
          <div className="flex items-center">
            <button
              type="button"
              onClick={handleCopyFlowLink}
              title="Copy share link"
              className={`nodrag inline-flex h-8 items-center gap-1.5 border border-border/60 bg-background/60 px-2.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground ${
                canRename ? 'rounded-l-md border-r-0' : 'rounded-md'
              }`}
            >
              <span>No. {flowId.toLocaleString()}</span>
              {copiedId ? (
                <Check className="size-3 text-primary" />
              ) : (
                <Copy className="size-3" />
              )}
            </button>
            {canRename && (
              <Popover
                open={renameOpen}
                onOpenChange={(open) => {
                  setRenameOpen(open);
                  if (open) setRenameError(null);
                }}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    title="Name this flow"
                    aria-label="Name this flow"
                    className="nodrag grid h-8 w-7 place-items-center rounded-r-md border border-border/60 bg-background/60 text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                  >
                    <Pencil className="size-3" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  side="bottom"
                  align="end"
                  sideOffset={12}
                  className="w-64 rounded-lg p-3 shadow-lg"
                >
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleRename();
                    }}
                    className="flex flex-col gap-2"
                  >
                    <input
                      type="text"
                      autoFocus
                      maxLength={48}
                      placeholder="Name this flow"
                      aria-label="Flow name"
                      value={flowName}
                      onChange={(event) => {
                        setFlowName(event.target.value);
                        if (renameError) setRenameError(null);
                      }}
                      className="nodrag h-8 w-full rounded-md border border-border bg-background/60 px-2.5 text-xs text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary/60"
                    />
                    {renameError && (
                      <p role="alert" className="text-[11px] text-destructive">
                        {renameError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={renaming}
                      className="inline-flex h-8 w-full items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {renaming ? 'Saving…' : 'Save name'}
                    </button>
                  </form>
                </PopoverContent>
              </Popover>
            )}
          </div>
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

        <ControlButton
          title="Add node"
          onClick={onAddNode}
          className="nokey nodrag nopan rounded-full"
        >
          <Plus className="size-4" aria-hidden="true" />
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
            className="nowheel w-[min(520px,calc(100vw-24px))] overflow-hidden rounded-lg p-0 shadow-lg"
          >
            <PatternPanel />
          </PopoverContent>
        </Popover>

        <AppearancePopover />
        <AppInfoPopover />
      </Panel>
    </>
  );
}
