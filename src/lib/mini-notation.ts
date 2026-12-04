export type MiniNode =
  | { type: 'seq'; items: MiniNode[]; mod?: string }
  | { type: 'alt'; items: MiniNode[]; mod?: string }
  | { type: 'stack'; items: MiniNode[]; mod?: string }
  | { type: 'rest'; mod?: string }
  | { type: 'atom'; value: string; mod?: string };

const MOD_RE = /^(?:[*!/@](?:\d+(?:\.\d+)?|\.\d+))+/;

export function parseMiniNotation(input: string): MiniNode | null {
  const src = input.trim();
  if (!src) return null;
  // Bail out on Euclidean parens like (3,8) or nested modifiers like *<1 2>
  if (/[()?:]/.test(src) || /[*!/@][<[]/.test(src)) return null;

  let pos = 0;

  function skipWs() {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
  }

  function readMod(): string | undefined {
    const match = MOD_RE.exec(src.slice(pos));
    if (!match) return undefined;
    pos += match[0].length;
    return match[0];
  }

  function parseList(stopChar?: string): MiniNode[] | null {
    const groups: MiniNode[][] = [[]];
    while (pos < src.length) {
      skipWs();
      if (stopChar && src[pos] === stopChar) break;
      if (src[pos] === ',') {
        pos++;
        groups.push([]);
        continue;
      }
      const item = parseItem();
      if (!item) return null;
      groups[groups.length - 1].push(item);
    }
    if (groups.length > 1) {
      const stackItems = groups
        .filter((g) => g.length > 0)
        .map((g): MiniNode => (g.length === 1 ? g[0] : { type: 'seq', items: g }));
      return [{ type: 'stack', items: stackItems }];
    }
    return groups[0];
  }

  function parseItem(): MiniNode | null {
    skipWs();
    if (pos >= src.length) return null;
    const ch = src[pos];

    if (ch === '[' || ch === '<') {
      const close = ch === '[' ? ']' : '>';
      pos++;
      const items = parseList(close);
      if (!items || src[pos] !== close) return null;
      pos++;
      const mod = readMod();
      if (ch === '<') {
        return { type: 'alt', items, ...(mod ? { mod } : {}) };
      }
      if (items.length === 1 && items[0].type === 'stack') {
        return { ...items[0], ...(mod ? { mod } : {}) };
      }
      return { type: 'seq', items, ...(mod ? { mod } : {}) };
    }

    if (ch === '~') {
      pos++;
      const mod = readMod();
      return { type: 'rest', ...(mod ? { mod } : {}) };
    }

    const start = pos;
    while (pos < src.length && !/[\s[\]<>,*!/@]/.test(src[pos])) pos++;
    if (pos === start) return null;
    const value = src.slice(start, pos);
    const mod = readMod();
    return { type: 'atom', value, ...(mod ? { mod } : {}) };
  }

  const top = parseList();
  if (!top || top.length === 0 || pos !== src.length) return null;
  return top.length === 1 ? top[0] : { type: 'seq', items: top };
}

export function serializeMiniNotation(node: MiniNode, isRoot = true): string {
  const mod = node.mod ?? '';
  switch (node.type) {
    case 'rest':
      return `~${mod}`;
    case 'atom':
      return `${node.value}${mod}`;
    case 'alt':
      return `<${node.items.map((i) => serializeMiniNotation(i, false)).join(' ')}>${mod}`;
    case 'stack':
      return `[${node.items.map((i) => serializeMiniNotation(i, false)).join(', ')}]${mod}`;
    case 'seq': {
      const inner = node.items
        .map((i) => serializeMiniNotation(i, false))
        .join(' ');
      return isRoot && !mod ? inner : `[${inner}]${mod}`;
    }
  }
}

export function hasMiniSyntax(input: string): boolean {
  return /[<[\],~*!/@]/.test(input);
}
