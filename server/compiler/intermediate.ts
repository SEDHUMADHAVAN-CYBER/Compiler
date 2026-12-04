import type { ASTNode, TACInstruction, TACOp } from '../../shared/compilerTypes.ts';

export interface DeclaredVariable {
  name: string;
  dataType: string;
  isConst: boolean;
  arraySize?: number;
  line: number;
}

export interface IntermediateCodeResult {
  instructions: TACInstruction[];
  declaredVariables: DeclaredVariable[];
}

const BINARY_OP_MAP: Record<string, TACOp> = {
  '+': 'ADD',
  '-': 'SUB',
  '*': 'MUL',
  '/': 'DIV',
  '%': 'MOD',
  '==': 'EQ',
  '!=': 'NEQ',
  '<': 'LT',
  '>': 'GT',
  '<=': 'LTE',
  '>=': 'GTE',
  '&&': 'AND',
  '||': 'OR',
};

const OP_SYMBOL_MAP: Partial<Record<TACOp, string>> = {
  ADD: '+',
  SUB: '-',
  MUL: '*',
  DIV: '/',
  MOD: '%',
  EQ: '==',
  NEQ: '!=',
  LT: '<',
  GT: '>',
  LTE: '<=',
  GTE: '>=',
  AND: '&&',
  OR: '||',
};

export function formatTACInstruction(inst: Omit<TACInstruction, 'text'>): string {
  switch (inst.op) {
    case 'ASSIGN':
      return `${inst.result} = ${inst.arg1}`;
    case 'NEG':
      return `${inst.result} = -${inst.arg1}`;
    case 'NOT':
      return `${inst.result} = !${inst.arg1}`;
    case 'LABEL':
      return `${inst.label}:`;
    case 'GOTO':
      return `goto ${inst.label}`;
    case 'IF_FALSE':
      return `ifFalse ${inst.arg1} goto ${inst.label}`;
    case 'IF_TRUE':
      return `ifTrue ${inst.arg1} goto ${inst.label}`;
    case 'RETURN':
      return inst.arg1 !== undefined ? `return ${inst.arg1}` : 'return';
    case 'PARAM':
      return `param ${inst.arg1}`;
    case 'CALL':
      return inst.result
        ? `${inst.result} = call ${inst.arg1}, ${inst.arg2 ?? '0'}`
        : `call ${inst.arg1}, ${inst.arg2 ?? '0'}`;
    case 'FUNC_BEGIN':
      return `func_begin ${inst.label}`;
    case 'FUNC_END':
      return `func_end ${inst.label}`;
    case 'ARRAY_LOAD':
      return `${inst.result} = ${inst.arg1}[${inst.arg2}]`;
    case 'ARRAY_STORE':
      return `${inst.result}[${inst.arg1}] = ${inst.arg2}`;
    case 'DECL':
      return `decl ${inst.dataType ?? 'int'} ${inst.result}`;
    default: {
      const sym = OP_SYMBOL_MAP[inst.op] ?? inst.op;
      return `${inst.result} = ${inst.arg1} ${sym} ${inst.arg2}`;
    }
  }
}

/**
 * Intermediate Code Generator (Three-Address Code).
 * Lowers the verified AST into a flat, ordered sequence of three-address
 * instructions with explicit temporaries (t1, t2, ...) and control-flow labels (L1, L2, ...).
 */
export function generateIntermediateCode(ast: ASTNode): IntermediateCodeResult {
  const instructions: TACInstruction[] = [];
  const declaredVariables: DeclaredVariable[] = [];
  let tempCounter = 1;
  let labelCounter = 1;
  let idCounter = 1;

  const newTemp = (): string => `t${tempCounter++}`;
  const newLabel = (): string => `L${labelCounter++}`;

  const emit = (partial: Omit<TACInstruction, 'id' | 'text'>): TACInstruction => {
    const base = { ...partial, id: idCounter++ };
    const inst: TACInstruction = {
      ...base,
      text: formatTACInstruction(base),
    };
    instructions.push(inst);
    return inst;
  };

  function genStatement(node: ASTNode | null | undefined): void {
    if (!node) return;

    switch (node.type) {
      case 'Program': {
        for (const stmt of node.body ?? []) {
          genStatement(stmt);
        }
        break;
      }

      case 'FunctionDeclaration': {
        const fnName = node.name ?? 'main';
        emit({
          op: 'FUNC_BEGIN',
          label: fnName,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        for (const param of node.params ?? []) {
          declaredVariables.push({
            name: param.name,
            dataType: param.dataType,
            isConst: false,
            line: param.line,
          });
        }
        for (const stmt of node.body ?? []) {
          genStatement(stmt);
        }
        emit({
          op: 'FUNC_END',
          label: fnName,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        break;
      }

      case 'BlockStatement': {
        for (const stmt of node.body ?? []) {
          genStatement(stmt);
        }
        break;
      }

      case 'VariableDeclaration': {
        for (const decl of node.declarations ?? []) {
          if (decl.name) {
            declaredVariables.push({
              name: decl.name,
              dataType: decl.dataType ?? node.dataType ?? 'int',
              isConst: Boolean(decl.isConst),
              arraySize: decl.arraySize,
              line: decl.line ?? node.line ?? 1,
            });
          }
          if (decl.init && decl.name) {
            const rhs = genExpression(decl.init);
            emit({
              op: 'ASSIGN',
              result: decl.name,
              arg1: rhs,
              sourceLine: decl.line ?? node.line,
            });
          }
        }
        break;
      }

      case 'ExpressionStatement': {
        if (node.expression) {
          genExpression(node.expression);
        }
        break;
      }

      case 'IfStatement': {
        const condAddr = genExpression(node.condition);
        if (node.alternate) {
          const elseLabel = newLabel();
          const endLabel = newLabel();
          emit({
            op: 'IF_FALSE',
            arg1: condAddr,
            label: elseLabel,
            sourceLine: node.line,
            hasSideEffect: true,
          });
          genStatement(node.consequent);
          emit({
            op: 'GOTO',
            label: endLabel,
            sourceLine: node.line,
            hasSideEffect: true,
          });
          emit({
            op: 'LABEL',
            label: elseLabel,
            sourceLine: node.line,
            hasSideEffect: true,
          });
          genStatement(node.alternate);
          emit({
            op: 'LABEL',
            label: endLabel,
            sourceLine: node.line,
            hasSideEffect: true,
          });
        } else {
          const endLabel = newLabel();
          emit({
            op: 'IF_FALSE',
            arg1: condAddr,
            label: endLabel,
            sourceLine: node.line,
            hasSideEffect: true,
          });
          genStatement(node.consequent);
          emit({
            op: 'LABEL',
            label: endLabel,
            sourceLine: node.line,
            hasSideEffect: true,
          });
        }
        break;
      }

      case 'WhileStatement': {
        const startLabel = newLabel();
        const endLabel = newLabel();
        emit({
          op: 'LABEL',
          label: startLabel,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        const condAddr = genExpression(node.condition);
        emit({
          op: 'IF_FALSE',
          arg1: condAddr,
          label: endLabel,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        for (const stmt of node.body ?? []) {
          genStatement(stmt);
        }
        emit({
          op: 'GOTO',
          label: startLabel,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        emit({
          op: 'LABEL',
          label: endLabel,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        break;
      }

      case 'ForStatement': {
        if (node.init) {
          if (node.init.type === 'VariableDeclaration') {
            genStatement(node.init);
          } else {
            genExpression(node.init);
          }
        }
        const startLabel = newLabel();
        const endLabel = newLabel();
        emit({
          op: 'LABEL',
          label: startLabel,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        if (node.test) {
          const condAddr = genExpression(node.test);
          emit({
            op: 'IF_FALSE',
            arg1: condAddr,
            label: endLabel,
            sourceLine: node.line,
            hasSideEffect: true,
          });
        }
        for (const stmt of node.body ?? []) {
          genStatement(stmt);
        }
        if (node.update) {
          genExpression(node.update);
        }
        emit({
          op: 'GOTO',
          label: startLabel,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        emit({
          op: 'LABEL',
          label: endLabel,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        break;
      }

      case 'ReturnStatement': {
        const val = node.argument ? genExpression(node.argument) : undefined;
        emit({
          op: 'RETURN',
          arg1: val,
          sourceLine: node.line,
          hasSideEffect: true,
        });
        break;
      }

      case 'EmptyStatement':
      default:
        break;
    }
  }

  function genExpression(node: ASTNode | null | undefined): string {
    if (!node) return '0';

    switch (node.type) {
      case 'Literal': {
        return String(node.value);
      }

      case 'Identifier': {
        return node.name ?? '';
      }

      case 'AssignmentExpression': {
        const rhs = genExpression(node.right);
        if (node.left?.type === 'ArrayAccess' && node.left.name) {
          const idx = genExpression(node.left.index);
          emit({
            op: 'ARRAY_STORE',
            result: node.left.name,
            arg1: idx,
            arg2: rhs,
            sourceLine: node.line,
            hasSideEffect: true,
          });
          return rhs;
        }
        const target = node.left?.name ?? '';
        emit({
          op: 'ASSIGN',
          result: target,
          arg1: rhs,
          sourceLine: node.line,
        });
        return target;
      }

      case 'BinaryExpression': {
        const leftAddr = genExpression(node.left);
        const rightAddr = genExpression(node.right);
        const op = BINARY_OP_MAP[node.operator ?? '+'] ?? 'ADD';
        const temp = newTemp();
        emit({
          op,
          result: temp,
          arg1: leftAddr,
          arg2: rightAddr,
          sourceLine: node.line,
        });
        return temp;
      }

      case 'UnaryExpression': {
        const operandAddr = genExpression(node.operand);
        if (node.operator === '+') {
          return operandAddr;
        }
        const temp = newTemp();
        emit({
          op: node.operator === '!' ? 'NOT' : 'NEG',
          result: temp,
          arg1: operandAddr,
          sourceLine: node.line,
        });
        return temp;
      }

      case 'UpdateExpression': {
        const varName = node.operand?.name ?? '';
        const op: TACOp = node.operator === '++' ? 'ADD' : 'SUB';
        if (node.prefix) {
          const temp = newTemp();
          emit({ op, result: temp, arg1: varName, arg2: '1', sourceLine: node.line });
          emit({ op: 'ASSIGN', result: varName, arg1: temp, sourceLine: node.line });
          return varName;
        } else {
          const oldVal = newTemp();
          emit({ op: 'ASSIGN', result: oldVal, arg1: varName, sourceLine: node.line });
          const updated = newTemp();
          emit({ op, result: updated, arg1: varName, arg2: '1', sourceLine: node.line });
          emit({ op: 'ASSIGN', result: varName, arg1: updated, sourceLine: node.line });
          return oldVal;
        }
      }

      case 'ArrayAccess': {
        const idx = genExpression(node.index);
        const temp = newTemp();
        emit({
          op: 'ARRAY_LOAD',
          result: temp,
          arg1: node.name ?? '',
          arg2: idx,
          sourceLine: node.line,
        });
        return temp;
      }

      case 'CallExpression': {
        const argVals = (node.arguments ?? []).map((arg) => genExpression(arg));
        for (const val of argVals) {
          emit({
            op: 'PARAM',
            arg1: val,
            sourceLine: node.line,
            hasSideEffect: true,
          });
        }
        const temp = newTemp();
        emit({
          op: 'CALL',
          result: temp,
          arg1: node.callee ?? '',
          arg2: String(argVals.length),
          sourceLine: node.line,
          hasSideEffect: true,
        });
        return temp;
      }

      default:
        return '0';
    }
  }

  genStatement(ast);
  return { instructions, declaredVariables };
}
