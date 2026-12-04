import {
  parseMiniNotation,
  serializeMiniNotation,
  type MiniNode,
} from '@/lib/strudel/mini-notation';
import { cn } from '@/lib/utils';

function replaceAtPath(
  root: MiniNode,
  path: number[],
  next: MiniNode,
): MiniNode {
  if (path.length === 0) return next;
  const [head, ...rest] = path;
  if (root.type === 'seq' || root.type === 'alt' || root.type === 'stack') {
    return {
      ...root,
      items: root.items.map((item, idx) =>
        idx === head ? replaceAtPath(item, rest, next) : item,
      ),
    };
  }
  return root;
}

function isBinaryAtom(node: MiniNode): boolean {
  return (
    node.type === 'atom' &&
    (node.value === '0' ||
      node.value === '1' ||
      node.value === 'x' ||
      node.value === 't' ||
      node.value === 'f')
  );
}

function toggleNode(node: MiniNode): MiniNode | null {
  if (node.type === 'rest') {
    return { type: 'atom', value: 'x', ...(node.mod ? { mod: node.mod } : {}) };
  }
  if (node.type === 'atom') {
    if (node.value === '0') return { ...node, value: '1' };
    if (node.value === '1') return { ...node, value: '0' };
    if (node.value === 'x')
      return { type: 'rest', ...(node.mod ? { mod: node.mod } : {}) };
    if (node.value === 't') return { ...node, value: 'f' };
    if (node.value === 'f') return { ...node, value: 't' };
  }
  return null;
}

function ModBadge({
  mod,
  onChange,
}: {
  mod?: string;
  onChange?: (nextMod: string | undefined) => void;
}) {
  if (!mod) return null;
  const match = /^([*!/@])(\d+(?:\.\d+)?|\.\d+)$/.exec(mod);
  if (!match || !onChange) {
    return (
      <span className="rounded bg-primary/15 px-1 py-0.5 font-mono text-[9px] font-semibold text-primary">
        {mod}
      </span>
    );
  }
  const [, op, rawNum] = match;
  const val = Number(rawNum);
  const step = Number.isInteger(val) ? 1 : 0.25;
  return (
    <span className="nodrag inline-flex items-center overflow-hidden rounded border border-border/70 bg-background/80 font-mono text-[10px]">
      <span className="px-1 text-muted-foreground">{op}</span>
      <button
        type="button"
        aria-label="Decrease rate"
        onClick={(e) => {
          e.stopPropagation();
          onChange(`${op}${Math.max(0.25, Number((val - step).toFixed(3)))}`);
        }}
        className="px-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        −
      </button>
      <span className="px-0.5 tabular-nums text-foreground">{val}</span>
      <button
        type="button"
        aria-label="Increase rate"
        onClick={(e) => {
          e.stopPropagation();
          onChange(`${op}${Number((val + step).toFixed(3))}`);
        }}
        className="px-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        +
      </button>
    </span>
  );
}

function MiniNodeRenderer({
  node,
  path,
  onReplace,
  depth = 0,
}: {
  node: MiniNode;
  path: number[];
  onReplace: (path: number[], next: MiniNode) => void;
  depth?: number;
}) {
  if (node.type === 'rest') {
    const toggled = toggleNode(node);
    return (
      <button
        type="button"
        onClick={() => toggled && onReplace(path, toggled)}
        className="nodrag inline-flex h-8 min-w-8 items-center justify-center gap-0.5 rounded-md border border-dashed border-border/70 bg-muted/20 px-1.5 font-mono text-xs text-muted-foreground/60 transition-colors hover:border-border hover:text-foreground"
      >
        <span>~</span>
        <ModBadge mod={node.mod} />
      </button>
    );
  }

  if (node.type === 'atom') {
    if (isBinaryAtom(node)) {
      const on = node.value === '1' || node.value === 'x' || node.value === 't';
      const toggled = toggleNode(node);
      return (
        <button
          type="button"
          aria-pressed={on}
          onClick={() => toggled && onReplace(path, toggled)}
          className={cn(
            'nodrag inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border px-1.5 font-mono text-xs transition-colors',
            on
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground',
          )}
        >
          <span>{node.value === '0' || node.value === '1' ? path[path.length - 1] + 1 : node.value}</span>
          <ModBadge mod={node.mod} />
        </button>
      );
    }

    const numeric = /^-?(?:\d+\.?\d*|\.\d+)$/.test(node.value);
    return (
      <span className="inline-flex h-8 items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-2 font-mono text-xs text-foreground">
        <input
          aria-label="Pattern value"
          value={node.value}
          size={Math.max(2, Math.min(8, node.value.length))}
          inputMode={numeric ? 'decimal' : undefined}
          onChange={(e) => {
            const val = e.target.value.trim();
            if (val) onReplace(path, { ...node, value: val });
          }}
          className="nodrag nopan w-auto min-w-4 bg-transparent text-center font-mono text-xs text-foreground outline-none"
        />
        <ModBadge mod={node.mod} />
      </span>
    );
  }

  if (node.type === 'stack') {
    return (
      <div className="inline-flex items-center gap-1 rounded-md border border-primary/35 bg-primary/5 p-1">
        <div className="flex flex-col gap-1">
          {node.items.map((item, idx) => (
            <MiniNodeRenderer
              key={idx}
              node={item}
              path={[...path, idx]}
              onReplace={onReplace}
              depth={depth + 1}
            />
          ))}
        </div>
        <ModBadge
          mod={node.mod}
          onChange={(nextMod) => onReplace(path, { ...node, mod: nextMod })}
        />
      </div>
    );
  }

  if (node.type === 'alt') {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border/80 bg-muted/25 p-1.5">
        <span className="font-mono text-[10px] text-muted-foreground/70">
          &lt;&gt;
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {node.items.map((item, idx) => (
            <MiniNodeRenderer
              key={idx}
              node={item}
              path={[...path, idx]}
              onReplace={onReplace}
              depth={depth + 1}
            />
          ))}
        </div>
        <ModBadge
          mod={node.mod}
          onChange={(nextMod) => onReplace(path, { ...node, mod: nextMod })}
        />
      </div>
    );
  }

  // seq: [a b c]
  return (
    <div
      className={cn(
        'inline-flex flex-wrap items-center gap-1',
        (depth > 0 || node.mod) &&
          'rounded-md border border-border/60 bg-background/50 p-1',
      )}
    >
      {node.items.map((item, idx) => (
        <MiniNodeRenderer
          key={idx}
          node={item}
          path={[...path, idx]}
          onReplace={onReplace}
          depth={depth + 1}
        />
      ))}
      <ModBadge
        mod={node.mod}
        onChange={(nextMod) => onReplace(path, { ...node, mod: nextMod })}
      />
    </div>
  );
}

export function MiniNotationView({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const ast = parseMiniNotation(value);
  if (!ast) return null;

  const handleReplace = (path: number[], nextNode: MiniNode) => {
    const updated = replaceAtPath(ast, path, nextNode);
    onChange(serializeMiniNotation(updated, true));
  };

  return (
    <div className="flex max-w-80 flex-wrap items-center justify-center">
      <MiniNodeRenderer node={ast} path={[]} onReplace={handleReplace} />
    </div>
  );
}
