import {
  parse,
  type Comment,
  type Expression,
  type ModuleDeclaration,
  type Program,
  type Statement,
} from 'acorn';
import { nanoid } from 'nanoid';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import {
  chordBarsToChordPadData,
  parseChordProgressionSections,
  parseChordSymbolPattern,
} from '@/components/nodes/instruments/pad/chords';
import { parseScaleString } from '@/components/nodes/effects/scale/scale';
import { hydraCodeToNodes } from '../hydra/to-nodes';
import { expressionValue, signals, type StrudelCall } from './calls';
import { formatChainCode } from './highlight';
import {
  parseDegreeMiniToPads,
  parsePitchedMiniToPadVoices,
} from './mini-to-pad';

const NOT_STRUDEL_ERROR = "That doesn't look like Strudel code.";

type ProgramStatement = Statement | ModuleDeclaration;

type Built = {
  nodes: AppNode[];
  edges: Edge[];
  sinkIds: string[];
  width: number;
  height: number;
};

const H_GAP = 88;
const V_GAP = 56;

const COLON_DISTORT_OPS = new Set([
  'diode', 'asym', 'soft', 'hard', 'cubic', 'fold', 'sinefold', 'chebyshev', 'dist', 'distort',
]);

function parseColonNumbers(str: string): number[] | null {
  const parts = str.trim().split(':');
  if (parts.length !== 2) return null;
  const nums = parts.map((p) => Number(p.trim()));
  return nums.every((n) => Number.isFinite(n)) ? nums : null;
}

const HYDRA_ROOTS = new Set([
  'osc', 'noise', 'voronoi', 'shape', 'gradient', 'src', 'solid', 'prev',
  'render', 'hush', 'setResolution', 'setFunction', 'update', 'speed', 'bpm',
  'a', 'o0', 'o1', 'o2', 'o3', 's0', 's1', 's2', 's3',
]);

function looksLikeStrudelExpr(expr: Expression): boolean {
  if (expr.type === 'Identifier') return signals.includes(expr.name);
  if (expr.type === 'CallExpression' || expr.type === 'TaggedTemplateExpression') {
    return true;
  }
  if (expr.type === 'MemberExpression' && expr.object.type !== 'Super') {
    return looksLikeStrudelExpr(expr.object);
  }
  if (expr.type === 'AwaitExpression') {
    return looksLikeStrudelExpr(expr.argument);
  }
  return false;
}

function staticString(
  expr: Expression,
  vars: Map<string, string>,
): string | null {
  if (expr.type === 'Literal' && typeof expr.value === 'string') return expr.value;
  if (
    expr.type === 'TemplateLiteral' &&
    expr.expressions.length === 0 &&
    expr.quasis.length === 1
  ) {
    return expr.quasis[0].value.cooked ?? expr.quasis[0].value.raw;
  }
  if (expr.type === 'Identifier' && vars.has(expr.name)) {
    return vars.get(expr.name)!;
  }
  return null;
}

function staticNumber(expr: Expression): number | null {
  if (expr.type === 'Literal' && typeof expr.value === 'number') {
    return Number.isFinite(expr.value) ? expr.value : null;
  }
  if (expr.type === 'UnaryExpression' && (expr.operator === '-' || expr.operator === '+')) {
    const inner = staticNumber(expr.argument);
    return inner === null ? null : expr.operator === '-' ? -inner : inner;
  }
  if (expr.type === 'BinaryExpression') {
    const l = staticNumber(expr.left as Expression);
    const r = staticNumber(expr.right);
    if (l === null || r === null) return null;
    if (expr.operator === '+') return l + r;
    if (expr.operator === '-') return l - r;
    if (expr.operator === '*') return l * r;
    if (expr.operator === '/' && r !== 0) return l / r;
  }
  return null;
}

function rootIdent(expr: Expression): string | null {
  let cur: Expression | null = expr;
  while (cur) {
    if (cur.type === 'Identifier') return cur.name;
    if (cur.type === 'CallExpression') cur = cur.callee as Expression;
    else if (cur.type === 'MemberExpression' && cur.object.type !== 'Super')
      cur = cur.object;
    else cur = null;
  }
  return null;
}

function isInitHydra(stmt: ProgramStatement): boolean {
  if (stmt.type !== 'ExpressionStatement') return false;
  const e =
    stmt.expression.type === 'AwaitExpression'
      ? stmt.expression.argument
      : stmt.expression;
  return (
    e.type === 'CallExpression' &&
    e.callee.type === 'Identifier' &&
    e.callee.name === 'initHydra'
  );
}

function isHydraStmt(stmt: ProgramStatement): boolean {
  if (stmt.type !== 'ExpressionStatement') return false;
  const e = stmt.expression;
  if (
    e.type === 'AssignmentExpression' &&
    e.left.type === 'Identifier' &&
    (e.left.name === 'speed' ||
      e.left.name === 'bpm' ||
      e.left.name === 'update')
  ) {
    return true;
  }
  if (
    e.type === 'CallExpression' &&
    e.callee.type === 'MemberExpression' &&
    !e.callee.computed &&
    e.callee.property.type === 'Identifier' &&
    e.callee.property.name === 'out'
  ) {
    return true;
  }
  const root = rootIdent(e);
  return Boolean(root && HYDRA_ROOTS.has(root) && e.type === 'CallExpression');
}

function parseSampleMapArg(expr: Expression, code: string) {
  if (expr.type !== 'ObjectExpression') return null;
  const map: Record<string, string | string[]> = Object.create(null);
  for (const prop of expr.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') return null;
    const key =
      prop.key.type === 'Identifier'
        ? prop.key.name
        : prop.key.type === 'Literal'
          ? String(prop.key.value)
          : null;
    const val = expressionValue(prop.value as Expression, code);
    const ok =
      typeof val === 'string' ||
      (Array.isArray(val) && val.every((item) => typeof item === 'string'));
    if (!key || !ok) return null;
    map[key] = val as string | string[];
  }
  return map;
}

type MethodStep = {
  name: string;
  args: Expression[];
  raw: string;
};

/** Flatten `root.a(1).b(2)` into `{ base: root, methods: [a(1), b(2)] }`. */
function flattenChain(expr: Expression, code: string): {
  base: Expression;
  methods: MethodStep[];
} {
  const methods: MethodStep[] = [];
  let cur = expr;
  while (
    cur.type === 'CallExpression' &&
    !cur.optional &&
    cur.callee.type === 'MemberExpression' &&
    !cur.callee.computed &&
    !cur.callee.optional &&
    cur.callee.property.type === 'Identifier' &&
    cur.callee.object.type !== 'Super' &&
    !cur.arguments.some((a) => a.type === 'SpreadElement')
  ) {
    methods.unshift({
      name: cur.callee.property.name,
      args: cur.arguments as Expression[],
      raw: code.slice(cur.callee.property.start, cur.end),
    });
    cur = cur.callee.object;
  }
  return { base: cur, methods };
}

function estimateSize(type: string, data: Record<string, unknown>) {
  if (type === 'pad-node') {
    const steps = typeof data.steps === 'number' ? data.steps : 8;
    return { width: Math.max(264, steps * 48 + 48), height: 440 };
  }
  if (type === 'chord-node') {
    const count = Array.isArray(data.chords) ? data.chords.length : 4;
    return { width: 344, height: Math.max(210, Math.ceil(count / 4) * 66 + 140) };
  }
  if (type === 'scale-node') return { width: 268, height: 192 };
  if (type === 'scope-node') return { width: 296, height: 248 };
  if (type === 'synth-select-node') return { width: 268, height: data.bank ? 236 : 196 };
  if (type === 'samples-node') return { width: 312, height: 120 };
  if (type === 'hydra-node') return { width: 344, height: 260 };
  if (type === 'expression-node') {
    const text = String(data.expression ?? '');
    const lines = Math.min(8, Math.max(2, Math.ceil(text.length / 34), text.split('\n').length));
    return { width: 344, height: Math.max(140, lines * 24 + 90) };
  }
  const calls = Array.isArray(data.calls) ? (data.calls as StrudelCall[]) : [];
  const knobCount = calls.reduce((acc, c) => acc + Math.max(1, c.args.length), 0);
  const cols = Math.min(3, Math.max(1, knobCount));
  return { width: Math.max(240, cols * 102 + 56), height: 184 };
}

function shift(nodes: AppNode[], dx: number, dy: number): AppNode[] {
  return nodes.map((n) => ({
    ...n,
    position: { x: n.position.x + dx, y: n.position.y + dy },
  }));
}

function stackVertically(branches: Built[]): Built {
  let y = 0;
  let maxW = 0;
  const nodes: AppNode[] = [];
  const edges: Edge[] = [];
  const sinkIds: string[] = [];
  for (const b of branches) {
    nodes.push(...shift(b.nodes, 0, y));
    edges.push(...b.edges);
    sinkIds.push(...b.sinkIds);
    maxW = Math.max(maxW, b.width);
    y += b.height + V_GAP;
  }
  return { nodes, edges, sinkIds, width: maxW, height: Math.max(0, y - V_GAP) };
}

const DOC_TAG_RE = /@(?:title|by|author|license|url|credit|from|source)\b/i;
const COMMENTED_CODE_RE = /^(?:\$:|setcp[ms]\s*\(|\.[a-zA-Z_$]|(?:const|let|var)\s+)/;

function extractFlowNotes(
  comments: Comment[],
  firstStmtStart: number,
): string | undefined {
  const lines: string[] = [];
  for (const comment of comments) {
    const isHeader = comment.end <= firstStmtStart;
    const parts =
      comment.type === 'Block'
        ? comment.value
            .split(/\r?\n/)
            .map((line) => line.replace(/^\s*\*\s?/, '').trim())
        : [comment.value.trim()];

    for (const part of parts) {
      if (!part) continue;
      const hasDocTag = DOC_TAG_RE.test(part);
      if (!isHeader && !hasDocTag) continue;
      if (!hasDocTag && COMMENTED_CODE_RE.test(part)) continue;
      lines.push(part);
    }
  }
  const text = lines.join('\n').trim();
  return text || undefined;
}

export function codeToNodes(
  code: string,
  origin: { x: number; y: number },
  beatsPerCycle = 4,
): {
  cpm?: string;
  notes?: string;
  nodes: AppNode[];
  edges: Edge[];
} {
  let program: Program;
  const comments: Comment[] = [];
  try {
    program = parse(code, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      onComment: comments,
    });
  } catch {
    throw new Error(NOT_STRUDEL_ERROR);
  }
  const firstStmtStart =
    program.body.length > 0 ? program.body[0].start : code.length;
  const notes = extractFlowNotes(comments, firstStmtStart);

  let cps: number | undefined;
  let hasHydraInit = false;
  const hydraLines: string[] = [];
  const stringVars = new Map<string, string>();
  const samples: { source?: string; sampleMap?: Record<string, string | string[]> }[] = [];
  const audioExprs: Expression[] = [];
  const setupStmts: string[] = [];
  const trailingExprs: Expression[] = [];

  for (const stmt of program.body) {
    if (
      stmt.type === 'LabeledStatement' &&
      stmt.label.name === '$' &&
      stmt.body.type === 'ExpressionStatement'
    ) {
      audioExprs.push(stmt.body.expression);
      continue;
    }

    if (stmt.type === 'VariableDeclaration') {
      let allStrings = stmt.declarations.length > 0;
      for (const decl of stmt.declarations) {
        const val =
          decl.id.type === 'Identifier' && decl.init
            ? staticString(decl.init, stringVars)
            : null;
        if (decl.id.type === 'Identifier' && val !== null) {
          stringVars.set(decl.id.name, val);
        } else {
          allStrings = false;
        }
      }
      if (allStrings) {
        const rawDecl = code.slice(stmt.start, stmt.end);
        hydraLines.push(rawDecl);
        setupStmts.push(rawDecl);
        continue;
      }
    }

    if (isInitHydra(stmt)) {
      hasHydraInit = true;
      continue;
    }
    if (isHydraStmt(stmt)) {
      hydraLines.push(code.slice(stmt.start, stmt.end));
      continue;
    }

    if (stmt.type === 'ExpressionStatement') {
      const e = stmt.expression;
      if (
        e.type === 'CallExpression' &&
        e.callee.type === 'Identifier' &&
        !e.arguments.some((a) => a.type === 'SpreadElement')
      ) {
        const name = e.callee.name;
        const args = e.arguments as Expression[];
        if (name === 'all' && /\b(?:scope|fft|pianoroll|punchcard|spiral|spectrum)\b/.test(code.slice(stmt.start, stmt.end))) {
          continue;
        }
        if ((name === 'setcps' || name === 'setcpm') && args.length === 1) {
          const val = staticNumber(args[0]);
          if (val !== null && val > 0) {
            cps = name === 'setcpm' ? val / 60 : val;
            continue;
          }
        }
        if (name === 'samples' && args.length === 1) {
          const str = staticString(args[0], stringVars);
          if (str !== null) {
            samples.push({ source: str });
            continue;
          }
          const map = parseSampleMapArg(args[0], code);
          if (map) {
            samples.push({ sampleMap: map });
            continue;
          }
        }
      }
      trailingExprs.push(e);
      continue;
    }

    setupStmts.push(code.slice(stmt.start, stmt.end));
  }

  // If no `$:` labels were used, the last expression statement is the audio pattern
  if (audioExprs.length === 0 && trailingExprs.length > 0) {
    const last = trailingExprs.pop()!;
    for (const prev of trailingExprs) setupStmts.push(code.slice(prev.start, prev.end));
    audioExprs.push(last);
  } else {
    for (const prev of trailingExprs) setupStmts.push(code.slice(prev.start, prev.end));
  }

  const hasHydraExpr = hydraLines.some((l) => !/^\s*(?:let|const|var)\s+/.test(l));
  const hydra = hasHydraExpr
    ? hydraLines.join('\n')
    : hasHydraInit
      ? 'osc(10, 0.1, 0.8).out()'
      : undefined;

  const hasValidAudio = audioExprs.some(looksLikeStrudelExpr);
  if (!hasValidAudio && !hydra && samples.length === 0) {
    throw new Error(NOT_STRUDEL_ERROR);
  }

  const originX = origin.x;
  const originY = origin.y;
  const state = 'running' as const;
  const nextId = () => nanoid();
  const makeEdge = (source: string, target: string): Edge => ({
    id: nanoid(),
    source,
    target,
    type: 'default',
  });

  function singleNode(type: string, data: Record<string, unknown>): Built {
    const id = nextId();
    const size = estimateSize(type, data);
    return {
      nodes: [{ id, type, position: { x: 0, y: 0 }, data }],
      edges: [],
      sinkIds: [id],
      width: size.width,
      height: size.height,
    };
  }

  function chainRight(left: Built, type: string, data: Record<string, unknown>): Built {
    const id = nextId();
    const size = estimateSize(type, data);
    const height = Math.max(left.height, size.height);
    const leftY = Math.round((height - left.height) / 2);
    const rightY = Math.round((height - size.height) / 2);
    return {
      nodes: [
        ...shift(left.nodes, 0, leftY),
        { id, type, position: { x: left.width + H_GAP, y: rightY }, data },
      ],
      edges: [...left.edges, ...left.sinkIds.map((s) => makeEdge(s, id))],
      sinkIds: [id],
      width: left.width + H_GAP + size.width,
      height,
    };
  }

  function buildPadChain(pads: Record<string, unknown>[]): Built {
    let built: Built | null = null;
    pads.forEach((padData, i) => {
      const data = {
        title: pads.length > 1 ? `Pad ${i + 1}` : 'Pad',
        icon: 'Grid3x3' as const,
        ...padData,
        state,
      };
      built = built ? chainRight(built, 'pad-node', data) : singleNode('pad-node', data);
    });
    return built!;
  }

  function chainRate(left: Built, rate?: number): Built {
    if (rate === undefined || !Number.isFinite(rate) || rate <= 0 || Math.abs(rate - 1) < 1e-9) {
      return left;
    }
    const fitsTimeNode =
      rate >= 0.125 &&
      rate <= 8 &&
      Math.abs(rate * 8 - Math.round(rate * 8)) < 1e-6;
    if (fitsTimeNode) {
      return chainRight(left, 'time-node', {
        title: 'Time',
        icon: 'Clock',
        direction: 'forward',
        rate: Math.round(rate * 8) / 8,
        lateOffset: 0,
        state,
      });
    }
    const isSlow = rate < 1;
    const callName = isSlow ? 'slow' : 'fast';
    const val = Number((isSlow ? 1 / rate : rate).toFixed(6));
    return chainRight(left, 'effect-call-node', {
      title: callName,
      calls: [{ name: callName, args: [val] }],
      state,
    });
  }

  function buildBase(expr: Expression): Built {
    if (expr.type === 'Identifier' && signals.includes(expr.name)) {
      return singleNode('synth-select-node', { title: 'Sound', signal: expr.name, state });
    }

    if (
      expr.type === 'CallExpression' &&
      !expr.optional &&
      expr.callee.type === 'Identifier' &&
      !expr.arguments.some((a) => a.type === 'SpreadElement')
    ) {
      const name = expr.callee.name;
      const args = expr.arguments as Expression[];

      if (name === 'stack' && args.length > 0) {
        return stackVertically(args.map(buildExpr));
      }

      if ((name === 's' || name === 'sound') && args.length === 1) {
        const str = staticString(args[0], stringVars);
        if (str !== null) {
          return singleNode('synth-select-node', {
            title: 'Sound',
            sound: str,
            soundCall: name,
            rawSound: args[0].type === 'Literal' && code[args[0].start] === "'",
            state,
          });
        }
      }

      if (name === 'chord' && args.length === 1) {
        const str = staticString(args[0], stringVars);
        const symbols = str !== null ? parseChordSymbolPattern(str) : null;
        if (symbols) {
          return singleNode('chord-node', {
            title: 'Chords',
            icon: 'Music2',
            chords: symbols,
            voicing: false,
            state,
          });
        }
      }

      if (name === 'n' && args.length === 1) {
        const str = staticString(args[0], stringVars);
        const parsed = str !== null ? parseDegreeMiniToPads(str) : null;
        if (parsed) return chainRate(buildPadChain(parsed.pads), parsed.rate);
      }

      if (name === 'note' && args.length === 1) {
        const str = staticString(args[0], stringVars);
        if (str !== null) {
          const parsedChords = parseChordProgressionSections(str);
          if (parsedChords) {
            const { sections, rateMod } = parsedChords;
            let built: Built | null = null;
            sections.forEach((bars, i) => {
              const data = {
                title: sections.length > 1 ? `Chords ${i + 1}` : 'Chords',
                icon: 'Music2',
                ...chordBarsToChordPadData(bars),
                state,
              };
              built = built
                ? chainRight(built, 'chord-node', data)
                : singleNode('chord-node', data);
            });
            if (built && rateMod) {
              const rate = rateMod.op === '/' ? 1 / rateMod.value : rateMod.value;
              built = chainRate(built, rate);
            }
            return built!;
          }

          const voices = parsePitchedMiniToPadVoices(str);
          if (voices) {
            return stackVertically(
              voices.map((voice) =>
                voice.kind === 'pad'
                  ? chainRate(
                      chainRight(buildPadChain(voice.pads), 'scale-node', {
                        title: 'Scale',
                        icon: 'Music',
                        ...voice.scale,
                        state,
                      }),
                      voice.rate,
                    )
                  : singleNode('expression-node', {
                      title: 'Strudel',
                      expression: `note(${JSON.stringify(voice.pattern)})`,
                      state,
                    }),
              ),
            );
          }
        }
      }
    }

    return singleNode('expression-node', {
      title: 'Strudel',
      expression: formatChainCode(code.slice(expr.start, expr.end)),
      state,
    });
  }

  function parseScopeStep(step: MethodStep): Record<string, unknown> | null {
    if (step.name !== '_scope' && step.name !== 'scope' && step.name !== '_tscope') {
      return null;
    }
    if (step.args.length === 0) return {};
    if (step.args.length === 1 && step.args[0].type === 'ObjectExpression') {
      for (const prop of step.args[0].properties) {
        if (
          prop.type === 'Property' &&
          !prop.computed &&
          ((prop.key.type === 'Identifier' && prop.key.name === 'scale') ||
            (prop.key.type === 'Literal' && prop.key.value === 'scale'))
        ) {
          const val = staticNumber(prop.value as Expression);
          if (val !== null && val > 0) {
            return { scopeScale: String(val) };
          }
        }
      }
      return {};
    }
    return null;
  }

  function parseKnobCall(step: MethodStep): StrudelCall | null {
    if (step.args.length === 1) {
      const num = staticNumber(step.args[0]);
      if (num !== null) return { name: step.name, args: [num] };
      if (COLON_DISTORT_OPS.has(step.name)) {
        const str = staticString(step.args[0], stringVars);
        const pair = str !== null ? parseColonNumbers(str) : null;
        if (pair) return { name: step.name, args: pair, colonArgs: true };
      }
      return null;
    }
    if (step.args.length === 2) {
      const a = staticNumber(step.args[0]);
      const b = staticNumber(step.args[1]);
      if (a !== null && b !== null) {
        return { name: step.name, args: [a, b] };
      }
    }
    return null;
  }

  function buildExpr(expr: Expression): Built {
    const { base, methods } = flattenChain(expr, code);
    let current = buildBase(base);

    let i = 0;
    // Absorb `.offset(...)` and/or `.voicing()` directly into a `chord(...)` node
    if (current.nodes.length === 1 && current.nodes[0].type === 'chord-node') {
      if (methods[i]?.name === 'offset' && methods[i].args.length === 1) {
        const offStr = staticString(methods[i].args[0], stringVars);
        const offNum = offStr === null ? staticNumber(methods[i].args[0]) : null;
        if (offStr !== null || offNum !== null) {
          current.nodes[0].data.offset = offStr ?? String(offNum);
          i++;
        }
      }
      if (methods[i]?.name === 'voicing' && methods[i].args.length === 0) {
        current.nodes[0].data.voicing = true;
        i++;
      }
    }

    while (i < methods.length) {
      const m = methods[i];

      // .stack(a, b)
      if (m.name === 'stack' && m.args.length > 0) {
        current = stackVertically([current, ...m.args.map(buildExpr)]);
        i++;
        continue;
      }

      // .bank("rolandtr808") directly after a Sound node
      if (m.name === 'bank' && m.args.length === 1) {
        const bankStr = staticString(m.args[0], stringVars);
        const lastSink =
          current.sinkIds.length === 1
            ? current.nodes.find((n) => n.id === current.sinkIds[0])
            : undefined;
        if (
          bankStr !== null &&
          lastSink &&
          lastSink.type === 'synth-select-node' &&
          !lastSink.data.signal
        ) {
          lastSink.data.bank = bankStr;
          i++;
          continue;
        }
      }

      // .s("...") / .sound("...") / .piano()
      if ((m.name === 's' || m.name === 'sound') && m.args.length === 1) {
        const str = staticString(m.args[0], stringVars);
        if (str !== null) {
          let bank: string | undefined;
          if (methods[i + 1]?.name === 'bank' && methods[i + 1].args.length === 1) {
            const nextBank = staticString(methods[i + 1].args[0], stringVars);
            if (nextBank !== null) {
              bank = nextBank;
              i++;
            }
          }
          current = chainRight(current, 'synth-select-node', {
            title: 'Sound',
            sound: str,
            ...(bank ? { bank } : {}),
            soundCall: m.name,
            rawSound: m.args[0].type === 'Literal' && code[m.args[0].start] === "'",
            state,
          });
          i++;
          continue;
        }
      }
      if (m.name === 'piano' && m.args.length === 0) {
        current = chainRight(current, 'synth-select-node', {
          title: 'Sound',
          sound: 'piano',
          soundCall: 'sound',
          state,
        });
        i++;
        continue;
      }

      // .scale("C3:major")
      if (m.name === 'scale' && m.args.length === 1) {
        const str = staticString(m.args[0], stringVars);
        const parsed = str !== null ? parseScaleString(str) : null;
        if (parsed) {
          current = chainRight(current, 'scale-node', {
            title: 'Scale',
            icon: 'Music',
            ...parsed,
            state,
          });
          i++;
          continue;
        }
      }

      // ._scope() / .scope() / ._tscope()
      const scopeData = parseScopeStep(m);
      if (scopeData) {
        current = chainRight(current, 'scope-node', {
          title: 'Scope',
          icon: 'Activity',
          ...scopeData,
          state,
        });
        i++;
        continue;
      }

      // Coalesce consecutive numeric/colon knob effects up to 3 knobs per card
      const knobCalls: StrudelCall[] = [];
      let knobCount = 0;
      while (i < methods.length) {
        const parsed = parseKnobCall(methods[i]);
        if (!parsed) break;
        if (knobCount > 0 && knobCount + parsed.args.length > 3) break;
        knobCalls.push(parsed);
        knobCount += parsed.args.length;
        i++;
      }
      if (knobCalls.length > 0) {
        current = chainRight(current, 'effect-call-node', {
          title: knobCalls.map((c) => c.name).join(' · '),
          calls: knobCalls,
          state,
        });
        continue;
      }

      // Coalesce consecutive unrecognized methods into one clean Strudel node
      const codeFrags: string[] = [];
      while (i < methods.length) {
        const next = methods[i];
        const isNative =
          next.name === 'stack' ||
          (next.name === 'piano' && next.args.length === 0) ||
          ((next.name === 's' || next.name === 'sound') &&
            next.args.length === 1 &&
            staticString(next.args[0], stringVars) !== null) ||
          (next.name === 'scale' &&
            next.args.length === 1 &&
            staticString(next.args[0], stringVars) !== null &&
            parseScaleString(staticString(next.args[0], stringVars)!) !== null) ||
          parseScopeStep(next) !== null ||
          parseKnobCall(next) !== null;
        if (isNative) break;
        codeFrags.push(next.raw);
        i++;
      }
      if (codeFrags.length > 0) {
        const expr =
          codeFrags.length >= 2
            ? codeFrags.map((frag) => `.${frag}`).join('\n')
            : `.${codeFrags[0]}`;
        current = chainRight(current, 'expression-node', {
          title: 'Strudel',
          expression: expr,
          state,
        });
      }
    }

    return current;
  }

  const createdNodes: AppNode[] = [];
  const createdEdges: Edge[] = [];
  let utilX = originX;
  let utilH = 0;

  for (const sample of samples) {
    const size = estimateSize('samples-node', sample);
    createdNodes.push({
      id: nextId(),
      type: 'samples-node',
      position: { x: utilX, y: originY },
      data: { title: 'Samples', ...sample, state },
    });
    utilX += size.width + 64;
    utilH = Math.max(utilH, size.height);
  }

  if (hydra) {
    const builtHydra = hydraCodeToNodes(hydra, {
      originX: utilX,
      originY,
      state,
      nextId,
    });
    if (builtHydra) {
      createdNodes.push(...builtHydra.nodes);
      createdEdges.push(...builtHydra.edges);
      utilX += builtHydra.width + 64;
      utilH = Math.max(utilH, builtHydra.height);
    } else {
      const size = estimateSize('hydra-node', { code: hydra });
      createdNodes.push({
        id: nextId(),
        type: 'hydra-node',
        position: { x: utilX, y: originY },
        data: { title: 'Hydra', code: hydra, opacity: 0.45, state },
      });
      utilX += size.width + 64;
      utilH = Math.max(utilH, size.height);
    }
  }

  const patternY = utilH > 0 ? originY + utilH + 56 : originY;
  if (audioExprs.length > 0 && hasValidAudio) {
    const built =
      audioExprs.length === 1
        ? buildExpr(audioExprs[0])
        : stackVertically(audioExprs.map(buildExpr));
    const placed = shift(built.nodes, originX, patternY);
    const setup = setupStmts.join('\n').trim();
    if (setup && built.sinkIds[0]) {
      for (const item of placed) {
        if (item.id === built.sinkIds[0]) item.data.setup = setup;
      }
    }
    createdNodes.push(...placed);
    createdEdges.push(...built.edges);
  }

  return {
    ...(cps === undefined
      ? {}
      : { cpm: String(Number((cps * 60 * beatsPerCycle).toFixed(8))) }),
    ...(notes ? { notes } : {}),
    nodes: createdNodes,
    edges: createdEdges,
  };
}
