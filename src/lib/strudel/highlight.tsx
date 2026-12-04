import type { ReactNode } from 'react';

const TOKEN_RE =
  /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\$:|(?:\b(?:await|async|return|setcpm|setcps|stack|arrange|cat|chord|note|sound|samples|initHydra)\b)|\.[a-zA-Z_]\w*|\b\d+(?:\.\d+)?\b|[()[\]{}.,;])/g;

const KEYWORDS =
  /^(?:await|async|return|setcpm|setcps|stack|arrange|cat|chord|note|sound|samples|initHydra)$/;

export function highlightStrudelLine(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of line.matchAll(TOKEN_RE)) {
    const index = match.index ?? 0;
    const token = match[0];
    if (index > lastIndex) {
      nodes.push(line.slice(lastIndex, index));
    }

    let className = '';
    if (token.startsWith('//')) {
      className = 'italic text-muted-foreground/60';
    } else if (
      token.startsWith('"') ||
      token.startsWith("'") ||
      token.startsWith('`')
    ) {
      className = 'text-primary';
    } else if (token.startsWith('.') && token.length > 1) {
      nodes.push(
        <span key={key++} className="text-muted-foreground">
          .
        </span>,
      );
      nodes.push(
        <span key={key++} className="text-sky-600 dark:text-sky-300">
          {token.slice(1)}
        </span>,
      );
      lastIndex = index + token.length;
      continue;
    } else if (/^\d/.test(token)) {
      className = 'text-amber-600 dark:text-amber-300';
    } else if (token === '$:' || KEYWORDS.test(token)) {
      className = 'font-semibold text-foreground';
    } else {
      className = 'text-muted-foreground';
    }

    nodes.push(
      <span key={key++} className={className}>
        {token}
      </span>,
    );
    lastIndex = index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes.length > 0 ? nodes : [' '];
}

export function highlightStrudelCode(code: string): ReactNode[] {
  const lines = code.split('\n');
  return lines.map((line, index) => (
    <span key={index}>
      {highlightStrudelLine(line)}
      {index < lines.length - 1 ? '\n' : null}
    </span>
  ));
}

function splitTopLevelChain(line: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '/' && line[i + 1] === '/') break;
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (
      depth === 0 &&
      ch === '.' &&
      i > start &&
      /[a-zA-Z_$]/.test(line[i + 1] ?? '')
    ) {
      // Avoid breaking right after a bare prefix like "$: " or empty leading dot
      const prefix = line.slice(start, i).trim();
      if (prefix && prefix !== '$:') {
        parts.push(line.slice(start, i));
        start = i;
      }
    }
  }
  parts.push(line.slice(start));
  return parts;
}

export function formatChainCode(code: string): string {
  if (!code.trim()) return code;
  const inputLines = code.split('\n');
  const out: string[] = [];

  for (let i = 0; i < inputLines.length; i++) {
    const raw = inputLines[i];
    const trimmed = raw.trim();
    const isCommentedTrack = trimmed.startsWith('// $:');
    const isTrack = trimmed.startsWith('$:') || isCommentedTrack;

    // Add breathing room before each track block
    if (isTrack && out.length > 0 && out[out.length - 1] !== '') {
      out.push('');
    }

    const commentPrefix = isCommentedTrack ? '// ' : '';
    const body = isCommentedTrack ? trimmed.slice(3) : raw;
    const parts = splitTopLevelChain(body);

    if (parts.length >= 3 || (parts.length === 2 && body.length > 56)) {
      out.push(`${commentPrefix}${parts[0].trimEnd()}`);
      for (let j = 1; j < parts.length; j++) {
        out.push(`${commentPrefix}  ${parts[j].trim()}`);
      }
    } else {
      out.push(raw);
    }
  }

  return out.join('\n');
}
