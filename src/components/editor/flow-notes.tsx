import { useState, type ReactNode } from 'react';
import { Panel } from '@xyflow/react';
import { Check, Pencil, X } from 'lucide-react';
import { hasProfanity } from '@/lib/profanity';
import { useAppStore } from '@/store/app-store';

type ParsedNotes = {
  title?: string;
  by: string[];
  extras: string[];
};

function parseFlowNotes(raw: string): ParsedNotes {
  const result: ParsedNotes = { by: [], extras: [] };
  const hasExplicitTags = /(?:^|\n)\s*(?:\/\/\s*)?@(?:title|by|author)\b/i.test(
    raw,
  );
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.replace(/^\/\/\s?/, '').trim();
    if (!line) continue;

    const titleMatch = /^@title\s+(.+)$/i.exec(line);
    if (titleMatch && !result.title) {
      result.title = titleMatch[1].trim();
      continue;
    }

    const byMatch = /^(?:@(?:by|author)|by)\s+(.+)$/i.exec(line);
    if (byMatch) {
      result.by.push(byMatch[1].trim());
      continue;
    }

    const cleaned = line
      .replace(/^@(?:credit|from|source|url|license)\s+/i, '')
      .replace(/\s+@by\s+/gi, ' ')
      .trim();
    if (!cleaned) continue;

    if (!hasExplicitTags && !result.title) {
      result.title = cleaned;
    } else {
      result.extras.push(cleaned);
    }
  }
  return result;
}

const URL_RE = /(https?:\/\/[^\s)]+)/g;

function renderTextWithLinks(text: string): ReactNode {
  const parts = text.split(URL_RE);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={idx}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
        className="underline decoration-primary/50 underline-offset-2 transition-colors hover:text-primary"
      >
        {part.replace(/^https?:\/\//, '')}
      </a>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

export function FlowNotes() {
  const notes = useAppStore((state) => state.notes);
  const setNotes = useAppStore((state) => state.setNotes);
  const [editing, setEditing] = useState(false);

  const hasNotes = notes.trim().length > 0;
  const flagged = hasProfanity(notes);
  const parsed = parseFlowNotes(notes);

  return (
    <Panel position="bottom-right" className="m-3! sm:m-6!">
      <div className="nodrag nopan group relative max-w-[min(320px,calc(100vw-80px))] overflow-hidden rounded-md border border-border/70 bg-card/95 px-3 py-2 shadow-sm backdrop-blur-sm sm:py-2.5">
        {editing ? (
          <div className="w-[min(272px,calc(100vw-108px))] space-y-2">
            <textarea
              autoFocus
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Escape' ||
                  ((event.metaKey || event.ctrlKey) && event.key === 'Enter')
                ) {
                  setEditing(false);
                }
              }}
              placeholder="Track title&#10;by Your Name"
              className={`nowheel box-border w-full resize-none rounded border bg-background/70 px-2 py-1.5 font-mono text-sm leading-relaxed text-foreground outline-none sm:text-[11px] ${
                flagged
                  ? 'border-destructive focus:border-destructive'
                  : 'border-border/70 focus:border-primary/60'
              }`}
            />
            {flagged && (
              <p className="text-[11px] text-destructive">Keep it PG!</p>
            )}
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="inline-flex h-7 items-center gap-1 rounded bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:h-6 sm:px-2 sm:text-[11px]"
              >
                <Check className="size-3" />
                <span>Done</span>
              </button>
            </div>
          </div>
        ) : hasNotes ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setEditing(true)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setEditing(true);
              }
            }}
            className="cursor-pointer pr-12"
          >
            <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 opacity-75 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
              <button
                type="button"
                aria-label="Edit notes"
                title="Edit notes"
                onClick={(event) => {
                  event.stopPropagation();
                  setEditing(true);
                }}
                className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Pencil className="size-3" />
              </button>
              <button
                type="button"
                aria-label="Clear notes"
                title="Clear notes"
                onClick={(event) => {
                  event.stopPropagation();
                  setNotes('');
                }}
                className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>

            {parsed.title && (
              <p className="truncate text-xs font-semibold tracking-tight text-foreground">
                {parsed.title}
              </p>
            )}
            {parsed.by.map((author, idx) => (
              <p
                key={`by-${idx}`}
                className="mt-0.5 truncate text-[11px] text-muted-foreground"
              >
                by{' '}
                <span className="text-foreground/90">
                  {renderTextWithLinks(author)}
                </span>
              </p>
            ))}
            {parsed.extras.map((line, idx) => (
              <p
                key={`extra-${idx}`}
                className="mt-0.5 font-mono text-[10.5px] leading-snug text-muted-foreground break-words"
              >
                {renderTextWithLinks(line)}
              </p>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>Title</span>
            <Pencil className="size-3 opacity-70" />
          </button>
        )}
      </div>
    </Panel>
  );
}
