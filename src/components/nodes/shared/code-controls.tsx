export function CodeControls({
  values,
  onChange,
}: {
  values: { expression?: string };
  onChange: (updates: Partial<{ expression?: string }>) => void;
}) {
  const code = values.expression ?? '';
  const rows = Math.min(6, Math.max(2, code.split('\n').length));
  return (
    <div className="nodrag w-68 px-3 pt-0.5 pb-3">
      <textarea
        aria-label="Strudel code"
        rows={rows}
        spellCheck={false}
        value={code}
        onChange={(event) => onChange({ expression: event.target.value })}
        className="nodrag nopan w-full resize-y rounded-md border border-border/70 bg-muted/35 p-2 font-mono text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
      />
    </div>
  );
}
