import { Check, Copy } from 'lucide-react';
import { useCopyText } from '@/hooks/use-copy-text';
import { formatChainCode, highlightStrudelCode } from '@/lib/strudel/highlight';
import { nodeDefinitions } from '../nodes';
import { useAppStore } from '@/store/app-store';

export default function PatternPopup({ id }: { id: string }) {
  const node = useAppStore((state) =>
    state.nodes.find((item) => item.id === id),
  );
  const raw = node
    ? (nodeDefinitions[node.type]?.generatePattern(node.data, '') ?? '')
    : '';
  const code = formatChainCode(raw);
  const { copy: copyCode, status: copyStatus } = useCopyText(code);

  return (
    <div className="nodrag w-0 min-w-full px-2.5 pt-1 pb-2.5">
      <div className="relative overflow-hidden rounded-md border border-border/60 bg-background/85">
        <button
          type="button"
          disabled={!code}
          onClick={copyCode}
          aria-label="Copy node code"
          className="nodrag nopan absolute top-2 right-2 z-10 inline-flex h-6 items-center gap-1 rounded border border-border/60 bg-card/90 px-2 font-mono text-[10px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
        >
          {copyStatus === 'copied' ? (
            <>
              <Check className="size-2.5 text-primary" />
              <span className="text-foreground">Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-2.5" />
              <span>Copy</span>
            </>
          )}
        </button>
        <pre
          id={`preview-${id}`}
          className="nowheel max-h-44 overflow-x-hidden overflow-y-auto py-2.5 pr-16 pl-3 font-mono text-xs leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground/90 select-text"
        >
          {code ? (
            highlightStrudelCode(code)
          ) : (
            <span className="italic text-muted-foreground/50">
              {'// no pattern yet'}
            </span>
          )}
        </pre>
      </div>
    </div>
  );
}
