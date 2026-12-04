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

type BuiltHydraSubtree = {
  nodes: AppNode[];
  edges: Edge[];
  sinkId: string;
  width: number;
  height: number;
};

const H_GAP = 48;
const V_GAP = 24;

function evalNumericArg(expr: Expression): number | null {
  if (expr.type === 'Literal' && typeof expr.value === 'number') {
    return Number.isFinite(expr.value) ? expr.value : null;
  }
  if (
    expr.type === 'UnaryExpression' &&
    (expr.operator === '-' || expr.operator === '+')
  ) {
    const inner = evalNumericArg(expr.argument);
    if (inner === null) return null;
    return expr.operator === '-' ? -inner : inner;
  }
  if (expr.type === 'BinaryExpression') {
    const left = evalNumericArg(expr.left as Expression);
    const right = evalNumericArg(expr.right);
    if (left === null || right === null) return null;
    if (expr.operator === '+') return left + right;
    if (expr.operator === '-') return left - right;
    if (expr.operator === '*') return left * right;
    if (expr.operator === '/' && right !== 0) return left / right;
  }
  return null;
}

function evalParamArg(
  expr: Expression,
  stringVars: Map<string, string>,
): HydraParamValue | null {
  const num = evalNumericArg(expr);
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
    if (arg.type === 'Literal' && typeof arg.value === 'string') {
      return { pattern: arg.value };
    }
    if (
      arg.type === 'TemplateLiteral' &&
      arg.expressions.length === 0 &&
      arg.quasis.length === 1
    ) {
      return { pattern: arg.quasis[0].value.cooked ?? arg.quasis[0].value.raw };
    }
    if (arg.type === 'Identifier' && stringVars.has(arg.name)) {
      return { pattern: stringVars.get(arg.name)! };
    }
  }
  return null;
}

function estimateHydraNodeSize(paramCount: number, isOut = false) {
  if (isOut) return { width: 240, height: 150 };
  const cols = Math.min(3, Math.max(1, paramCount));
  const rows = Math.ceil(paramCount / 3);
  return {
    width: Math.max(224, cols * 96 + 40),
    height: paramCount === 0 ? 112 : Math.max(182, rows * 136 + 86),
  };
}

function shiftNodes(nodes: AppNode[], dx: number, dy: number): AppNode[] {
  return nodes.map((node) => ({
    ...node,
    position: { x: node.position.x + dx, y: node.position.y + dy },
  }));
}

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

  const stringVars = new Map<string, string>();
  for (const stmt of program.body) {
    if (stmt.type !== 'VariableDeclaration') continue;
    for (const decl of stmt.declarations) {
      if (decl.id.type !== 'Identifier' || !decl.init) continue;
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
      }
    }
  }

  function makeEdge(
    source: string,
    target: string,
    targetHandle?: string,
  ): Edge {
    return {
      id: nanoid(),
      source,
      target,
      type: 'default',
      ...(targetHandle ? { targetHandle } : {}),
    };
  }

  function buildExpr(expr: Expression): BuiltHydraSubtree | null {
    if (expr.type !== 'CallExpression' || expr.optional) return null;
    if (expr.arguments.some((a) => a.type === 'SpreadElement')) return null;
    const args = expr.arguments as Expression[];

    // Generator source call: osc(...), noise(...), src(o0), etc.
    if (expr.callee.type === 'Identifier') {
      const name = expr.callee.name;
      const spec = HYDRA_OPS_BY_NAME[name];
      if (!spec || spec.kind !== 'source') return null;

      let buffer = 'o0';
      const params = defaultParamsForOp(name);

      if (spec.bufferArg) {
        if (args.length > 1) return null;
        if (args.length === 1) {
          if (
            args[0].type !== 'Identifier' ||
            !/^[os][0-3]$/.test(args[0].name)
          ) {
            return null;
          }
          buffer = args[0].name;
        }
      } else {
        if (args.length > spec.params.length) return null;
        for (let i = 0; i < args.length; i++) {
          const val = evalParamArg(args[i], stringVars);
          if (val === null) return null;
          params[spec.params[i].key] = val;
        }
      }

      const id = options.nextId();
      const size = estimateHydraNodeSize(spec.params.length);
      return {
        nodes: [
          {
            id,
            type: hydraNodeTypeForKind('source'),
            position: { x: 0, y: 0 },
            data: {
              title: spec.label,
              op: spec.name,
              params,
              buffer,
              state: options.state,
            },
          },
        ],
        edges: [],
        sinkId: id,
        width: size.width,
        height: size.height,
      };
    }

    // Method call on a Hydra chain: .color(...), .diff(...), .modulate(...), .out(...)
    if (
      expr.callee.type === 'MemberExpression' &&
      !expr.callee.computed &&
      !expr.callee.optional &&
      expr.callee.property.type === 'Identifier' &&
      expr.callee.object.type !== 'Super'
    ) {
      const name = expr.callee.property.name;
      const receiver = buildExpr(expr.callee.object);
      if (!receiver) return null;

      if (name === 'out') {
        let buffer = 'o0';
        if (args.length > 1) return null;
        if (args.length === 1) {
          if (
            args[0].type !== 'Identifier' ||
            !/^o[0-3]$/.test(args[0].name)
          ) {
            return null;
          }
          buffer = args[0].name;
        }
        const id = options.nextId();
        const size = estimateHydraNodeSize(0, true);
        const totalHeight = Math.max(receiver.height, size.height);
        const selfY = Math.round((totalHeight - size.height) / 2);
        const recvY = Math.round((totalHeight - receiver.height) / 2);
        return {
          nodes: [
            ...shiftNodes(receiver.nodes, 0, recvY),
            {
              id,
              type: 'hydra-out-node',
              position: { x: receiver.width + H_GAP, y: selfY },
              data: {
                title: 'Output',
                buffer,
                opacity: 0.45,
                state: options.state,
              },
            },
          ],
          edges: [...receiver.edges, makeEdge(receiver.sinkId, id)],
          sinkId: id,
          width: receiver.width + H_GAP + size.width,
          height: totalHeight,
        };
      }

      const spec = HYDRA_OPS_BY_NAME[name];
      if (!spec || spec.kind === 'source') return null;

      const params = defaultParamsForOp(name);
      let textureSubtree: BuiltHydraSubtree | null = null;
      let paramStartIndex = 0;

      if (spec.takesTexture) {
        if (args.length < 1) return null;
        textureSubtree = buildExpr(args[0]);
        if (!textureSubtree) return null;
        paramStartIndex = 1;
      }

      const numericArgCount = args.length - paramStartIndex;
      if (numericArgCount > spec.params.length) return null;
      for (let i = 0; i < numericArgCount; i++) {
        const val = evalParamArg(args[paramStartIndex + i], stringVars);
        if (val === null) return null;
        params[spec.params[i].key] = val;
      }

      const id = options.nextId();
      const size = estimateHydraNodeSize(spec.params.length);

      if (!textureSubtree) {
        const totalHeight = Math.max(receiver.height, size.height);
        const selfY = Math.round((totalHeight - size.height) / 2);
        const recvY = Math.round((totalHeight - receiver.height) / 2);
        return {
          nodes: [
            ...shiftNodes(receiver.nodes, 0, recvY),
            {
              id,
              type: hydraNodeTypeForKind(spec.kind),
              position: { x: receiver.width + H_GAP, y: selfY },
              data: {
                title: spec.label,
                op: spec.name,
                params,
                state: options.state,
              },
            },
          ],
          edges: [...receiver.edges, makeEdge(receiver.sinkId, id)],
          sinkId: id,
          width: receiver.width + H_GAP + size.width,
          height: totalHeight,
        };
      }

      // 2-input Blend / Modulate node: stack receiver above texture branch
      const leftWidth = Math.max(receiver.width, textureSubtree.width);
      const leftHeight = receiver.height + V_GAP + textureSubtree.height;
      const totalHeight = Math.max(leftHeight, size.height);
      const selfY = Math.round((totalHeight - size.height) / 2);

      return {
        nodes: [
          ...receiver.nodes,
          ...shiftNodes(textureSubtree.nodes, 0, receiver.height + V_GAP),
          {
            id,
            type: hydraNodeTypeForKind('mod'),
            position: { x: leftWidth + H_GAP, y: selfY },
            data: {
              title: spec.label,
              op: spec.name,
              params,
              argumentSlots: [0],
              state: options.state,
            },
          },
        ],
        edges: [
          ...receiver.edges,
          ...textureSubtree.edges,
          makeEdge(receiver.sinkId, id),
          makeEdge(textureSubtree.sinkId, id, 'argument:0'),
        ],
        sinkId: id,
        width: leftWidth + H_GAP + size.width,
        height: totalHeight,
      };
    }

    return null;
  }

  const allNodes: AppNode[] = [];
  const allEdges: Edge[] = [];
  let cursorY = 0;
  let maxWidth = 0;

  for (const statement of program.body) {
    if (statement.type === 'VariableDeclaration') continue;
    if (statement.type !== 'ExpressionStatement') return null;
    let expr: Expression = statement.expression;
    if (expr.type === 'AwaitExpression') expr = expr.argument;
    if (
      expr.type === 'CallExpression' &&
      expr.callee.type === 'Identifier' &&
      expr.callee.name === 'initHydra'
    ) {
      continue;
    }
    const built = buildExpr(statement.expression);
    if (!built) return null;
    allNodes.push(...shiftNodes(built.nodes, options.originX, options.originY + cursorY));
    allEdges.push(...built.edges);
    maxWidth = Math.max(maxWidth, built.width);
    cursorY += built.height + V_GAP;
  }

  if (allNodes.length === 0) return null;

  return {
    nodes: allNodes,
    edges: allEdges,
    width: maxWidth,
    height: cursorY - V_GAP,
  };
}
