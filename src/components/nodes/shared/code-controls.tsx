import { highlightStrudelCode } from '@/lib/strudel/highlight';

export function CodeControls({
  values,
  onChange,
}: {
  values: { expression?: string };
  onChange: (updates: Partial<{ expression?: string }>) => void;
}) {
  const code = values.expression ?? '';

  return (
    <div className="nodrag w-80 px-2.5 pt-0.5 pb-2.5">
      <div className="nowheel relative max-h-64 overflow-x-hidden overflow-y-auto rounded-md border border-border/60 bg-background/85">
        <pre
          aria-hidden="true"
          className="pointer-events-none min-h-20 px-3.5 py-2.5 font-mono text-xs leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground/90"
        >
          {code ? (
            highlightStrudelCode(code)
          ) : (
            <span className="italic text-muted-foreground/50">
              {'// strudel expression'}
            </span>
          )}
          {'\n'}
        </pre>
        <textarea
          aria-label="Strudel code"
          spellCheck={false}
          value={code}
          onChange={(event) => onChange({ expression: event.target.value })}
          className="nodrag nopan absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent px-3.5 py-2.5 font-mono text-xs leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] text-transparent caret-foreground outline-none selection:bg-primary/25"
        />
      </div>
    </div>
  );
}
