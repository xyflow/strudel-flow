import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useCopyText } from '@/hooks/use-copy-text';
import { useAppStore } from '@/store/app-store';
import { compileHydraGraph } from '@/lib/hydra/compiler';
import { formatChainCode, highlightStrudelLine } from '@/lib/strudel/highlight';

export function PatternPanel() {
  const pattern = useAppStore((s) => s.pattern);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const nodes = useAppStore((s) => s.nodes);
  const edges = useAppStore((s) => s.edges);
  const [tab, setTab] = useState<'strudel' | 'hydra'>('strudel');

  const hydraCode = useMemo(
    () => compileHydraGraph(nodes, edges).code,
    [nodes, edges],
  );
  const activeTab = tab === 'hydra' && hydraCode ? 'hydra' : 'strudel';
  const rawCode = activeTab === 'hydra' ? hydraCode : pattern;
  const code = useMemo(() => formatChainCode(rawCode), [rawCode]);
  const { copy: handleCopy, status } = useCopyText(code);

  const lines = useMemo(
    () => (code.trim() ? code.split('\n') : []),
    [code],
  );

  return (
    <div className="flex w-full min-w-0 flex-col overflow-hidden rounded-lg bg-card text-card-foreground">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/30 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full transition-colors ${
              isPlaying && code.trim()
                ? 'bg-primary shadow-[0_0_8px_var(--primary)]'
                : 'bg-muted-foreground/35'
            }`}
          />
          {hydraCode ? (
            <div
              role="tablist"
              aria-label="Generated code"
              className="flex items-center gap-1 rounded-md border border-border/60 bg-background/60 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'strudel'}
                onClick={() => setTab('strudel')}
                className={`rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase transition-colors ${
                  activeTab === 'strudel'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Strudel
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'hydra'}
                onClick={() => setTab('hydra')}
                className={`rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase transition-colors ${
                  activeTab === 'hydra'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Hydra
              </button>
            </div>
          ) : (
            <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Strudel
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!code.trim()}
          onClick={handleCopy}
          aria-label="Copy code"
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border/60 bg-background/60 px-2.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
        >
          {status === 'copied' ? (
            <>
              <Check className="size-3 text-primary" />
              <span className="text-foreground">Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <div className="max-h-[56vh] min-h-28 overflow-x-hidden overflow-y-auto bg-background/85 py-3.5 font-mono text-xs leading-6 select-text">
        {lines.length === 0 ? (
          <div className="px-4 py-4 italic text-muted-foreground/60">
            {'// Add nodes to generate Strudel code'}
          </div>
        ) : (
          <div className="w-full min-w-0">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className={`flex min-w-0 px-4 transition-colors ${
                  line === '' ? 'h-3' : 'hover:bg-muted/25'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="mr-4 w-6 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground/35 select-none"
                >
                  {line === '' ? '' : idx + 1}
                </span>
                <code className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground/90">
                  {line === '' ? '' : highlightStrudelLine(line)}
                </code>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
