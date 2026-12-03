import {
  parse,
  type Comment,
  type Expression,
  type ModuleDeclaration,
  type Statement,
} from 'acorn';
import { expressionValue, signals, type StrudelCall } from './strudel-calls';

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
  'osc',
  'noise',
  'voronoi',
  'shape',
  'gradient',
  'src',
  'solid',
  'render',
  'hush',
  'o0',
  'o1',
  'o2',
  'o3',
  's0',
  's1',
  's2',
  's3',
]);

function numericValue(expression: Expression): number | undefined {
  if (expression.type === 'Literal' && typeof expression.value === 'number')
    return expression.value;
  if (expression.type !== 'BinaryExpression') return undefined;
  const left = numericValue(expression.left as Expression);
  const right = numericValue(expression.right);
  if (left === undefined || right === undefined) return undefined;
  if (expression.operator === '+') return left + right;
  if (expression.operator === '-') return left - right;
  if (expression.operator === '*') return left * right;
  if (expression.operator === '/') return left / right;
  return undefined;
}

function isInitHydraCall(statement: ProgramStatement): boolean {
  if (statement.type !== 'ExpressionStatement') return false;
  let expr: Expression = statement.expression;
  if (expr.type === 'AwaitExpression') expr = expr.argument;
  return (
    expr.type === 'CallExpression' &&
    expr.callee.type === 'Identifier' &&
    expr.callee.name === 'initHydra'
  );
}

function rootIdentifierName(expression: Expression): string | null {
  let current: Expression | null = expression;
  while (current) {
    if (current.type === 'Identifier') return current.name;
    if (current.type === 'CallExpression') {
      current = current.callee as Expression;
      continue;
    }
    if (
      current.type === 'MemberExpression' &&
      current.object.type !== 'Super'
    ) {
      current = current.object;
      continue;
    }
    current = null;
  }
  return null;
}

function isHydraExpression(expression: Expression): boolean {
  if (
    expression.type === 'CallExpression' &&
    expression.callee.type === 'MemberExpression' &&
    !expression.callee.computed &&
    expression.callee.property.type === 'Identifier' &&
    expression.callee.property.name === 'out'
  ) {
    return true;
  }
  const root = rootIdentifierName(expression);
  if (root && HYDRA_ROOTS.has(root)) {
    if (
      expression.type === 'CallExpression' &&
      expression.callee.type === 'Identifier' &&
      ['render', 'osc', 'noise', 'voronoi', 'shape', 'gradient', 'src', 'solid'].includes(
        expression.callee.name,
      )
    ) {
      return true;
    }
    if (expression.type === 'CallExpression') return true;
  }
  return false;
}

function isHydraStatement(statement: ProgramStatement): boolean {
  if (statement.type !== 'ExpressionStatement') return false;
  const expr = statement.expression;
  if (
    expr.type === 'AssignmentExpression' &&
    expr.left.type === 'Identifier' &&
    ['speed', 'bpm'].includes(expr.left.name)
  ) {
    return true;
  }
  return isHydraExpression(expr);
}

function isInlineSignalOrModifier(expression: Expression): boolean {
  const root = rootIdentifierName(expression);
  if (root && signals.includes(root)) return true;
  if (
    expression.type === 'CallExpression' &&
    expression.callee.type === 'Identifier' &&
    ['ply', 'fast', 'slow', 'rev', 'jux', 'iter', 'add', 'sub', 'mul', 'div'].includes(
      expression.callee.name,
    )
  ) {
    return true;
  }
  if (
    expression.type === 'CallExpression' &&
    expression.callee.type === 'MemberExpression' &&
    expression.callee.object.type === 'Literal' &&
    typeof expression.callee.object.value === 'string'
  ) {
    return true;
  }
  return false;
}

function extractMetadata(comments: Comment[]): ParsedProgramMetadata {
  const meta: ParsedProgramMetadata = {};
  for (const comment of comments) {
    const text = comment.value.trim();
    const quotedTitle = /^"([^"]+)"/.exec(text);
    if (quotedTitle && !meta.title) meta.title = quotedTitle[1].trim();
    const byMatch = /@by\s+([^\s@]+)/i.exec(text);
    if (byMatch && !meta.author) meta.author = byMatch[1].trim();
  }
  return meta;
}

function findStackLabel(
  comments: Comment[],
  calleeEnd: number,
  firstArgStart: number,
): string | undefined {
  const match = comments.find(
    (comment) =>
      comment.start >= calleeEnd && comment.end <= firstArgStart,
  );
  if (!match) return undefined;
  const cleaned = match.value.trim().replace(/^[-:*#\s]+/, '');
  return cleaned && cleaned.length <= 32 ? cleaned : undefined;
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

  const metadata = extractMetadata(comments);

  const labelled = program.body.filter(
    (statement) =>
      statement.type === 'LabeledStatement' &&
      statement.label.name === '$' &&
      statement.body.type === 'ExpressionStatement',
  );
  if (labelled.length) {
    const setup = program.body
      .filter((statement) => !labelled.includes(statement))
      .map((statement) => code.slice(statement.start, statement.end))
      .join('\n');
    const patterns = labelled.map((statement) => {
      if (
        statement.type !== 'LabeledStatement' ||
        statement.body.type !== 'ExpressionStatement'
      )
        return '';
      return code.slice(
        statement.body.expression.start,
        statement.body.expression.end,
      );
    });
    const parsed = parsePatternProgram(
      `${setup}\nstack(${patterns.join(', ')})`,
    );
    return { ...parsed, metadata: { ...metadata, ...parsed.metadata } };
  }

  let cps: number | undefined;
  let hasHydraInit = false;
  const hydraLines: string[] = [];
  const samples: {
    source?: string;
    sampleMap?: Record<string, string | string[]>;
  }[] = [];
  const remainingStatements: ProgramStatement[] = [];

  for (const statement of program.body) {
    if (isInitHydraCall(statement)) {
      hasHydraInit = true;
      continue;
    }
    if (isHydraStatement(statement)) {
      hydraLines.push(code.slice(statement.start, statement.end));
      continue;
    }
    const call =
      statement.type === 'ExpressionStatement' &&
      statement.expression.type === 'CallExpression'
        ? statement.expression
        : null;
    if (call?.callee.type === 'Identifier' && call.arguments.length === 1) {
      const arg = call.arguments[0];
      if (
        ['setcps', 'setcpm'].includes(call.callee.name) &&
        arg.type !== 'SpreadElement'
      ) {
        const value = numericValue(arg);
        if (value !== undefined && Number.isFinite(value) && value > 0) {
          cps = call.callee.name === 'setcpm' ? value / 60 : value;
          continue;
        }
      }
      if (call.callee.name === 'samples') {
        if (arg.type === 'Literal' && typeof arg.value === 'string') {
          samples.push({ source: arg.value });
          continue;
        }
        if (arg.type === 'ObjectExpression') {
          const sampleMap: Record<string, string | string[]> =
            Object.create(null);
          let valid = true;
          for (const property of arg.properties) {
            if (
              property.type !== 'Property' ||
              property.computed ||
              property.kind !== 'init'
            ) {
              valid = false;
              break;
            }
            const key =
              property.key.type === 'Identifier'
                ? property.key.name
                : property.key.type === 'Literal'
                  ? String(property.key.value)
                  : null;
            const value = expressionValue(property.value as Expression, code);
            if (
              !key ||
              !(
                typeof value === 'string' ||
                (Array.isArray(value) &&
                  value.every((item) => typeof item === 'string'))
              )
            ) {
              valid = false;
              break;
            }
            sampleMap[key] = value as string | string[];
          }
          if (valid) {
            samples.push({ sampleMap });
            continue;
          }
        }
      }
    }
    remainingStatements.push(statement);
  }

  const hydra =
    hydraLines.length > 0
      ? hydraLines.join('\n')
      : hasHydraInit
        ? 'osc(10, 0.1, 0.8).out()'
        : undefined;

  const last = remainingStatements.pop();
  if (!last) {
    if (hydra || samples.length > 0) {
      return {
        pattern: null,
        setup: '',
        samples,
        cps,
        hydra,
        metadata,
      };
    }
    throw new Error('End the code with the pattern you want to convert.');
  }
  if (last.type !== 'ExpressionStatement') {
    throw new Error('End the code with the pattern you want to convert.');
  }

  const setup = remainingStatements
    .map((statement) => code.slice(statement.start, statement.end))
    .join('\n');

  function visit(expression: Expression): PatternPart {
    if (expression.type === 'CallExpression' && !expression.optional) {
      const callee = expression.callee;
      if (expression.arguments.some((arg) => arg.type === 'SpreadElement'))
        return {
          expression: code.slice(expression.start, expression.end),
          inputs: [],
        };
      const args = expression.arguments as Expression[];
      if (
        callee.type === 'Identifier' &&
        callee.name === 'stack' &&
        args.length
      ) {
        const label = findStackLabel(comments, callee.end, args[0].start);
        return {
          call: { name: 'stack', args: [] },
          label,
          inputs: args.map(visit),
        };
      }
      const rawStrings = args.flatMap((arg, index) =>
        arg.type === 'Literal' &&
        typeof arg.value === 'string' &&
        code[arg.start] === "'"
          ? [index]
          : [],
      );
      const values = args.map((arg) => expressionValue(arg, code));
      if (callee.type === 'Identifier')
        return {
          call: { name: callee.name, args: values, rawStrings },
          inputs: [],
        };
      if (
        callee.type === 'MemberExpression' &&
        !callee.computed &&
        !callee.optional &&
        callee.property.type === 'Identifier' &&
        callee.object.type !== 'Super'
      ) {
        if (callee.property.name === 'stack')
          return {
            call: { name: 'stack', args: [] },
            inputs: [visit(callee.object), ...args.map(visit)],
          };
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
        args.forEach((arg, index) => {
          if (
            arg.type === 'CallExpression' &&
            !isInlineSignalOrModifier(arg)
          ) {
            bindings[index] = visit(arg);
          }
        });
        return {
          call: { name, args: values, rawStrings },
          inputs: [visit(receiver)],
          arguments: bindings,
        };
      }
    }
    return {
      expression: code.slice(expression.start, expression.end),
      inputs: [],
    };
  }

  return {
    pattern: visit(last.expression),
    setup,
    samples,
    cps,
    hydra,
    metadata,
  };
}
