import { parse, type Expression } from 'acorn';
import { nanoid } from 'nanoid';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import {
  defaultParamsForOp,
  HYDRA_OPS_BY_NAME,
  hydraNodeTypeForKind,
  type HydraParamValue,
} from './catalog';

type Built = {
  nodes: AppNode[];
  edges: Edge[];
  sinkId: string;
  width: number;
  height: number;
};

const H_GAP = 48;
const V_GAP = 24;

function evalNum(expr: Expression): number | null {
  if (expr.type === 'Literal' && typeof expr.value === 'number') {
    return Number.isFinite(expr.value) ? expr.value : null;
  }
  if (expr.type === 'UnaryExpression' && (expr.operator === '-' || expr.operator === '+')) {
    const n = evalNum(expr.argument);
    return n === null ? null : expr.operator === '-' ? -n : n;
  }
  if (expr.type === 'BinaryExpression') {
    const l = evalNum(expr.left as Expression);
    const r = evalNum(expr.right);
    if (l === null || r === null) return null;
    if (expr.operator === '+') return l + r;
    if (expr.operator === '-') return l - r;
    if (expr.operator === '*') return l * r;
    if (expr.operator === '/' && r !== 0) return l / r;
  }
  return null;
}

function evalParam(
  expr: Expression,
  vars: Map<string, string>,
): HydraParamValue | null {
  const num = evalNum(expr);
  if (num !== null) return num;
  if (
    expr.type === 'CallExpression' &&
    !expr.optional &&
    expr.callee.type === 'Identifier' &&
    expr.callee.name === 'H' &&
    expr.arguments.length === 1 &&
    expr.arguments[0].type !== 'SpreadElement'
  ) {
    const arg = expr.arguments[0];
    if (arg.type === 'Literal' && typeof arg.value === 'string') return { pattern: arg.value };
    if (arg.type === 'TemplateLiteral' && arg.expressions.length === 0 && arg.quasis.length === 1) {
      return { pattern: arg.quasis[0].value.cooked ?? arg.quasis[0].value.raw };
    }
    if (arg.type === 'Identifier' && vars.has(arg.name)) {
      return { pattern: vars.get(arg.name)! };
    }
  }
  return null;
}

const nodeSize = (paramCount: number, isOut = false) =>
  isOut
    ? { width: 240, height: 132 }
    : {
        width: Math.max(224, Math.min(3, Math.max(1, paramCount)) * 96 + 40),
        height: paramCount === 0 ? 112 : Math.max(182, Math.ceil(paramCount / 3) * 136 + 86),
      };

const shift = (nodes: AppNode[], dx: number, dy: number): AppNode[] =>
  nodes.map((n) => ({ ...n, position: { x: n.position.x + dx, y: n.position.y + dy } }));

export function hydraCodeToNodes(
  code: string,
  options: {
    originX: number;
    originY: number;
    state: 'running' | 'paused' | 'stopped';
    nextId: () => string;
  },
): { nodes: AppNode[]; edges: Edge[]; width: number; height: number } | null {
  let program;
  try {
    program = parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
  } catch {
    return null;
  }

  const vars = new Map<string, string>();
  for (const stmt of program.body) {
    if (stmt.type !== 'VariableDeclaration') continue;
    for (const d of stmt.declarations) {
      if (d.id.type !== 'Identifier' || !d.init) continue;
      if (d.init.type === 'Literal' && typeof d.init.value === 'string') {
        vars.set(d.id.name, d.init.value);
      } else if (d.init.type === 'TemplateLiteral' && d.init.expressions.length === 0 && d.init.quasis.length === 1) {
        vars.set(d.id.name, d.init.quasis[0].value.cooked ?? d.init.quasis[0].value.raw);
      }
    }
  }

  const makeEdge = (source: string, target: string, targetHandle?: string): Edge => ({
    id: nanoid(),
    source,
    target,
    type: 'default',
    ...(targetHandle ? { targetHandle } : {}),
  });

  function attach(
    inputs: { sub: Built; handle?: string }[],
    type: string,
    data: Record<string, unknown>,
    paramCount: number,
    isOut = false,
  ): Built {
    const id = options.nextId();
    const size = nodeSize(paramCount, isOut);
    if (inputs.length === 0) {
      return { nodes: [{ id, type, position: { x: 0, y: 0 }, data }], edges: [], sinkId: id, ...size };
    }
    let leftW = 0;
    let leftH = 0;
    const placed: AppNode[] = [];
    const newEdges: Edge[] = [];
    inputs.forEach(({ sub, handle }, i) => {
      placed.push(...shift(sub.nodes, 0, leftH));
      newEdges.push(...sub.edges, makeEdge(sub.sinkId, id, handle));
      leftW = Math.max(leftW, sub.width);
      leftH += sub.height + (i < inputs.length - 1 ? V_GAP : 0);
    });
    const height = Math.max(leftH, size.height);
    return {
      nodes: [...placed, { id, type, position: { x: leftW + H_GAP, y: Math.round((height - size.height) / 2) }, data }],
      edges: newEdges,
      sinkId: id,
      width: leftW + H_GAP + size.width,
      height,
    };
  }

  function build(expr: Expression): Built | null {
    if (expr.type !== 'CallExpression' || expr.optional || expr.arguments.some((a) => a.type === 'SpreadElement')) {
      return null;
    }
    const args = expr.arguments as Expression[];

    if (expr.callee.type === 'Identifier') {
      const spec = HYDRA_OPS_BY_NAME[expr.callee.name];
      if (!spec || spec.kind !== 'source') return null;
      const params = defaultParamsForOp(spec.name);
      let buffer = 's0';
      if (spec.bufferArg) {
        if (args.length > 1) return null;
        if (args.length === 1) {
          if (args[0].type !== 'Identifier' || !/^[os][0-3]$/.test(args[0].name)) return null;
          buffer = args[0].name;
        }
      } else {
        if (args.length > spec.params.length) return null;
        for (let i = 0; i < args.length; i++) {
          const val = evalParam(args[i], vars);
          if (val === null) return null;
          params[spec.params[i].key] = val;
        }
      }
      return attach([], hydraNodeTypeForKind('source'), {
        title: spec.label,
        op: spec.name,
        params,
        buffer,
        state: options.state,
      }, spec.params.length);
    }

    if (
      expr.callee.type === 'MemberExpression' &&
      !expr.callee.computed &&
      !expr.callee.optional &&
      expr.callee.property.type === 'Identifier' &&
      expr.callee.object.type !== 'Super'
    ) {
      const name = expr.callee.property.name;
      const receiver = build(expr.callee.object);
      if (!receiver) return null;

      if (name === 'out') {
        if (args.length > 1) return null;
        let buffer = 'o0';
        if (args.length === 1) {
          if (args[0].type !== 'Identifier' || !/^o[0-3]$/.test(args[0].name)) return null;
          buffer = args[0].name;
        }
        return attach([{ sub: receiver }], 'hydra-out-node', {
          title: 'Output',
          buffer,
          opacity: 0.45,
          state: options.state,
        }, 0, true);
      }

      const spec = HYDRA_OPS_BY_NAME[name];
      if (!spec || spec.kind === 'source') return null;
      const params = defaultParamsForOp(name);
      const inputs: { sub: Built; handle?: string }[] = [{ sub: receiver }];
      let startIdx = 0;
      if (spec.takesTexture) {
        if (args.length < 1) return null;
        const tex = build(args[0]);
        if (!tex) return null;
        inputs.push({ sub: tex, handle: 'argument:0' });
        startIdx = 1;
      }
      if (args.length - startIdx > spec.params.length) return null;
      for (let i = 0; i < args.length - startIdx; i++) {
        const val = evalParam(args[startIdx + i], vars);
        if (val === null) return null;
        params[spec.params[i].key] = val;
      }
      return attach(
        inputs,
        hydraNodeTypeForKind(spec.kind),
        {
          title: spec.label,
          op: spec.name,
          params,
          ...(spec.takesTexture ? { argumentSlots: [0] } : {}),
          state: options.state,
        },
        spec.params.length,
      );
    }

    return null;
  }

  const allNodes: AppNode[] = [];
  const allEdges: Edge[] = [];
  let cursorY = 0;
  let maxW = 0;

  for (const stmt of program.body) {
    if (stmt.type === 'VariableDeclaration') continue;
    if (stmt.type !== 'ExpressionStatement') return null;
    const expr = stmt.expression.type === 'AwaitExpression' ? stmt.expression.argument : stmt.expression;
    if (expr.type === 'CallExpression' && expr.callee.type === 'Identifier' && expr.callee.name === 'initHydra') {
      continue;
    }
    const built = build(stmt.expression);
    if (!built) return null;
    allNodes.push(...shift(built.nodes, options.originX, options.originY + cursorY));
    allEdges.push(...built.edges);
    maxW = Math.max(maxW, built.width);
    cursorY += built.height + V_GAP;
  }

  return allNodes.length
    ? { nodes: allNodes, edges: allEdges, width: maxW, height: cursorY - V_GAP }
    : null;
}
