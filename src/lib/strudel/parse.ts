import {
  parse,
  type Comment,
  type Expression,
  type ModuleDeclaration,
  type Statement,
} from 'acorn';
import { expressionValue, signals, type StrudelCall } from './calls';

type ProgramStatement = Statement | ModuleDeclaration;

export type PatternPart = {
  call?: StrudelCall;
  expression?: string;
  label?: string;
  inputs: PatternPart[];
  arguments?: Record<number, PatternPart>;
};

export type ParsedProgramMetadata = {
  title?: string;
  author?: string;
};

const HYDRA_ROOTS = new Set([
  'osc', 'noise', 'voronoi', 'shape', 'gradient', 'src', 'solid',
  'render', 'hush', 'o0', 'o1', 'o2', 'o3', 's0', 's1', 's2', 's3',
]);

const INLINE_HELPERS = new Set([
  'ply', 'fast', 'slow', 'rev', 'jux', 'iter', 'add', 'sub', 'mul', 'div',
]);

function numericValue(expr: Expression): number | undefined {
  if (expr.type === 'Literal' && typeof expr.value === 'number') return expr.value;
  if (expr.type !== 'BinaryExpression') return undefined;
  const l = numericValue(expr.left as Expression);
  const r = numericValue(expr.right);
  if (l === undefined || r === undefined) return undefined;
  if (expr.operator === '+') return l + r;
  if (expr.operator === '-') return l - r;
  if (expr.operator === '*') return l * r;
  if (expr.operator === '/') return l / r;
  return undefined;
}

function rootId(expr: Expression): string | null {
  let cur: Expression | null = expr;
  while (cur) {
    if (cur.type === 'Identifier') return cur.name;
    if (cur.type === 'CallExpression') cur = cur.callee as Expression;
    else if (cur.type === 'MemberExpression' && cur.object.type !== 'Super') cur = cur.object;
    else cur = null;
  }
  return null;
}

function isInitHydra(stmt: ProgramStatement): boolean {
  if (stmt.type !== 'ExpressionStatement') return false;
  const expr = stmt.expression.type === 'AwaitExpression' ? stmt.expression.argument : stmt.expression;
  return expr.type === 'CallExpression' && expr.callee.type === 'Identifier' && expr.callee.name === 'initHydra';
}

function isHydraStmt(stmt: ProgramStatement): boolean {
  if (stmt.type !== 'ExpressionStatement') return false;
  const expr = stmt.expression;
  if (expr.type === 'AssignmentExpression' && expr.left.type === 'Identifier' && ['speed', 'bpm'].includes(expr.left.name)) {
    return true;
  }
  if (
    expr.type === 'CallExpression' &&
    expr.callee.type === 'MemberExpression' &&
    !expr.callee.computed &&
    expr.callee.property.type === 'Identifier' &&
    expr.callee.property.name === 'out'
  ) {
    return true;
  }
  const root = rootId(expr);
  return Boolean(root && HYDRA_ROOTS.has(root) && expr.type === 'CallExpression');
}

function isInlineArg(expr: Expression): boolean {
  const root = rootId(expr);
  if (root && signals.includes(root)) return true;
  if (expr.type === 'CallExpression' && expr.callee.type === 'Identifier' && INLINE_HELPERS.has(expr.callee.name)) {
    return true;
  }
  return (
    expr.type === 'CallExpression' &&
    expr.callee.type === 'MemberExpression' &&
    expr.callee.object.type === 'Literal' &&
    typeof expr.callee.object.value === 'string'
  );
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
    const valid =
      typeof val === 'string' ||
      (Array.isArray(val) && val.every((item) => typeof item === 'string'));
    if (!key || !valid) return null;
    map[key] = val as string | string[];
  }
  return map;
}

export function parsePatternProgram(code: string): {
  pattern: PatternPart | null;
  setup: string;
  samples: { source?: string; sampleMap?: Record<string, string | string[]> }[];
  cps?: number;
  hydra?: string;
  metadata?: ParsedProgramMetadata;
} {
  const comments: Comment[] = [];
  const program = parse(code, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    onComment: comments,
  });

  const metadata: ParsedProgramMetadata = {};
  for (const c of comments) {
    const t = c.value.trim();
    const title = /^"([^"]+)"/.exec(t);
    if (title && !metadata.title) metadata.title = title[1].trim();
    const by = /@by\s+([^\s@]+)/i.exec(t);
    if (by && !metadata.author) metadata.author = by[1].trim();
  }

  // Handle Strudel `$:` labelled statements by combining into stack(...)
  const labelled = program.body.filter(
    (s) =>
      s.type === 'LabeledStatement' &&
      s.label.name === '$' &&
      s.body.type === 'ExpressionStatement',
  );
  if (labelled.length) {
    const setupText = program.body
      .filter((s) => !labelled.includes(s))
      .map((s) => code.slice(s.start, s.end))
      .join('\n');
    const patterns = labelled.map((s) =>
      s.type === 'LabeledStatement' && s.body.type === 'ExpressionStatement'
        ? code.slice(s.body.expression.start, s.body.expression.end)
        : '',
    );
    const parsed = parsePatternProgram(`${setupText}\nstack(${patterns.join(', ')})`);
    return { ...parsed, metadata: { ...metadata, ...parsed.metadata } };
  }

  let cps: number | undefined;
  let hasHydraInit = false;
  const hydraLines: string[] = [];
  const stringVars = new Map<string, string>();
  const samples: { source?: string; sampleMap?: Record<string, string | string[]> }[] = [];
  const remaining: ProgramStatement[] = [];

  for (const stmt of program.body) {
    if (stmt.type === 'VariableDeclaration') {
      let allSimpleStrings = stmt.declarations.length > 0;
      for (const decl of stmt.declarations) {
        if (decl.id.type !== 'Identifier' || !decl.init) {
          allSimpleStrings = false;
          continue;
        }
        if (decl.init.type === 'Literal' && typeof decl.init.value === 'string') {
          stringVars.set(decl.id.name, decl.init.value);
        } else if (
          decl.init.type === 'TemplateLiteral' &&
          decl.init.expressions.length === 0 &&
          decl.init.quasis.length === 1
        ) {
          stringVars.set(
            decl.id.name,
            decl.init.quasis[0].value.cooked ?? decl.init.quasis[0].value.raw,
          );
        } else {
          allSimpleStrings = false;
        }
      }
      if (allSimpleStrings) {
        hydraLines.push(code.slice(stmt.start, stmt.end));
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
    const call =
      stmt.type === 'ExpressionStatement' && stmt.expression.type === 'CallExpression'
        ? stmt.expression
        : null;
    if (call?.callee.type === 'Identifier' && call.callee.name === 'all') {
      // Skip visual-only global scope wrappers like `all(x => x.fft(4).scope(...))`
      const text = code.slice(stmt.start, stmt.end);
      if (/\b(?:scope|fft|pianoroll|punchcard|spiral|spectrum)\b/.test(text)) {
        continue;
      }
    }
    if (call?.callee.type === 'Identifier' && call.arguments.length === 1 && call.arguments[0].type !== 'SpreadElement') {
      const arg = call.arguments[0];
      if (['setcps', 'setcpm'].includes(call.callee.name)) {
        const val = numericValue(arg);
        if (val !== undefined && Number.isFinite(val) && val > 0) {
          cps = call.callee.name === 'setcpm' ? val / 60 : val;
          continue;
        }
      }
      if (call.callee.name === 'samples') {
        if (arg.type === 'Literal' && typeof arg.value === 'string') {
          samples.push({ source: arg.value });
          continue;
        }
        const sampleMap = parseSampleMapArg(arg, code);
        if (sampleMap) {
          samples.push({ sampleMap });
          continue;
        }
      }
    }
    remaining.push(stmt);
  }

  const hasHydraExpr = hydraLines.some((line) => !/^\s*(?:let|const|var)\s+/.test(line));
  const hydra = hasHydraExpr
    ? hydraLines.join('\n')
    : hasHydraInit
      ? 'osc(10, 0.1, 0.8).out()'
      : undefined;

  const last = remaining.pop();
  if (!last) {
    if (hydra || samples.length > 0) {
      return { pattern: null, setup: '', samples, cps, hydra, metadata };
    }
    throw new Error('End the code with the pattern you want to convert.');
  }
  if (last.type !== 'ExpressionStatement') {
    throw new Error('End the code with the pattern you want to convert.');
  }

  const setup = remaining.map((s) => code.slice(s.start, s.end)).join('\n');

  function visit(expr: Expression): PatternPart {
    if (expr.type === 'CallExpression' && !expr.optional && !expr.arguments.some((a) => a.type === 'SpreadElement')) {
      const args = expr.arguments as Expression[];
      const callee = expr.callee;

      if (callee.type === 'Identifier' && callee.name === 'stack' && args.length) {
        const comment = comments.find((c) => c.start >= callee.end && c.end <= args[0].start);
        const label = comment?.value.trim().replace(/^[-:*#\s]+/, '');
        return {
          call: { name: 'stack', args: [] },
          ...(label && label.length <= 32 ? { label } : {}),
          inputs: args.map(visit),
        };
      }

      const rawStrings = args.flatMap((a, i) =>
        a.type === 'Literal' && typeof a.value === 'string' && code[a.start] === "'" ? [i] : [],
      );
      const values = args.map((a) =>
        a.type === 'Identifier' && stringVars.has(a.name)
          ? stringVars.get(a.name)!
          : expressionValue(a, code),
      );

      if (callee.type === 'Identifier') {
        return { call: { name: callee.name, args: values, rawStrings }, inputs: [] };
      }

      if (
        callee.type === 'MemberExpression' &&
        !callee.computed &&
        !callee.optional &&
        callee.property.type === 'Identifier' &&
        callee.object.type !== 'Super'
      ) {
        if (callee.property.name === 'stack') {
          return { call: { name: 'stack', args: [] }, inputs: [visit(callee.object), ...args.map(visit)] };
        }
        let receiver = callee.object;
        let name = callee.property.name;
        while (
          receiver.type === 'MemberExpression' &&
          !receiver.computed &&
          !receiver.optional &&
          receiver.property.type === 'Identifier' &&
          receiver.object.type !== 'Super'
        ) {
          name = `${receiver.property.name}.${name}`;
          receiver = receiver.object;
        }
        const bindings: Record<number, PatternPart> = {};
        args.forEach((arg, idx) => {
          if (arg.type === 'CallExpression' && !isInlineArg(arg)) {
            bindings[idx] = visit(arg);
          }
        });
        return {
          call: { name, args: values, rawStrings },
          inputs: [visit(receiver)],
          arguments: bindings,
        };
      }
    }
    return { expression: code.slice(expr.start, expr.end), inputs: [] };
  }

  return { pattern: visit(last.expression), setup, samples, cps, hydra, metadata };
}
