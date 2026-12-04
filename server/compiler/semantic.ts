import type { ASTNode, CompilerError } from '../../shared/compilerTypes.ts';

interface SymbolEntry {
  name: string;
  dataType: string;
  isConst: boolean;
  isArray: boolean;
  isFunction: boolean;
  paramCount?: number;
  line: number;
  column: number;
}

class Scope {
  readonly symbols = new Map<string, SymbolEntry>();
  readonly parent: Scope | null;

  constructor(parent: Scope | null = null) {
    this.parent = parent;
  }

  define(entry: SymbolEntry): boolean {
    if (this.symbols.has(entry.name)) {
      return false;
    }
    this.symbols.set(entry.name, entry);
    return true;
  }

  resolve(name: string): SymbolEntry | null {
    const local = this.symbols.get(name);
    if (local) return local;
    return this.parent ? this.parent.resolve(name) : null;
  }
}

/**
 * Semantic Analyzer for Embedded C-subset.
 * Enforces variable declaration before use, prevents duplicate declarations,
 * guards const immutability, detects literal division by zero, and validates types.
 */
export function analyzeSemantics(ast: ASTNode): CompilerError[] {
  const errors: CompilerError[] = [];
  const globalScope = new Scope(null);

  const addError = (
    description: string,
    suggestion: string,
    node?: ASTNode | null,
  ) => {
    errors.push({
      type: 'SemanticError',
      phase: 'semantic',
      description,
      line: node?.line ?? 1,
      column: node?.column ?? 1,
      suggestion,
    });
  };

  function visitNode(
    node: ASTNode | null | undefined,
    scope: Scope,
    currentReturnType: string | null,
  ): string {
    if (!node) return 'unknown';

    switch (node.type) {
      case 'Program': {
        for (const stmt of node.body ?? []) {
          visitNode(stmt, scope, currentReturnType);
        }
        return 'void';
      }

      case 'FunctionDeclaration': {
        const fnName = node.name ?? '';
        const retType = node.dataType ?? 'int';
        const defined = scope.define({
          name: fnName,
          dataType: retType,
          isConst: false,
          isArray: false,
          isFunction: true,
          paramCount: node.params?.length ?? 0,
          line: node.line ?? 1,
          column: node.column ?? 1,
        });
        if (!defined) {
          addError(
            `Duplicate function declaration "${fnName}".`,
            `Rename "${fnName}" or remove the duplicate function definition.`,
            node,
          );
        }

        const fnScope = new Scope(scope);
        for (const param of node.params ?? []) {
          if (param.dataType === 'void') {
            addError(
              `Parameter "${param.name}" cannot have type "void".`,
              'Change the parameter type to int, float, or char.',
              { type: 'Param', line: param.line, column: param.column },
            );
          }
          if (
            !fnScope.define({
              name: param.name,
              dataType: param.dataType,
              isConst: false,
              isArray: false,
              isFunction: false,
              line: param.line,
              column: param.column,
            })
          ) {
            addError(
              `Duplicate parameter name "${param.name}" in function "${fnName}".`,
              'Give each function parameter a unique name.',
              { type: 'Param', line: param.line, column: param.column },
            );
          }
        }

        for (const stmt of node.body ?? []) {
          visitNode(stmt, fnScope, retType);
        }
        return retType;
      }

      case 'BlockStatement': {
        const blockScope = new Scope(scope);
        for (const stmt of node.body ?? []) {
          visitNode(stmt, blockScope, currentReturnType);
        }
        return 'void';
      }

      case 'VariableDeclaration': {
        for (const decl of node.declarations ?? []) {
          const varName = decl.name ?? '';
          const varType = decl.dataType ?? node.dataType ?? 'int';

          if (varType === 'void') {
            addError(
              `Variable "${varName}" cannot be declared with type "void".`,
              'Use int, float, or char for variable declarations.',
              decl,
            );
          }

          if (decl.isConst && !decl.init) {
            addError(
              `Constant variable "${varName}" must be initialized at declaration.`,
              `Assign an initial value, e.g., const ${varType} ${varName} = 0;`,
              decl,
            );
          }

          if (decl.arraySize !== undefined && decl.arraySize <= 0) {
            addError(
              `Array "${varName}" must have a positive size.`,
              `Use an array size greater than 0, e.g., ${varType} ${varName}[4];`,
              decl,
            );
          }

          if (decl.init) {
            const initType = visitNode(decl.init, scope, currentReturnType);
            if (initType === 'void') {
              addError(
                `Cannot initialize variable "${varName}" with a void expression.`,
                'Use a numeric, char, or value-returning expression.',
                decl,
              );
            }
          }

          const defined = scope.define({
            name: varName,
            dataType: varType,
            isConst: Boolean(decl.isConst),
            isArray: decl.arraySize !== undefined,
            isFunction: false,
            line: decl.line ?? 1,
            column: decl.column ?? 1,
          });

          if (!defined) {
            addError(
              `Duplicate declaration of variable "${varName}" in the same scope.`,
              `Remove the redeclaration or rename "${varName}".`,
              decl,
            );
          }
        }
        return 'void';
      }

      case 'IfStatement': {
        visitNode(node.condition, scope, currentReturnType);
        visitNode(node.consequent, scope, currentReturnType);
        if (node.alternate) {
          visitNode(node.alternate, scope, currentReturnType);
        }
        return 'void';
      }

      case 'WhileStatement': {
        visitNode(node.condition, scope, currentReturnType);
        for (const stmt of node.body ?? []) {
          visitNode(stmt, scope, currentReturnType);
        }
        return 'void';
      }

      case 'ForStatement': {
        const loopScope = new Scope(scope);
        if (node.init) visitNode(node.init, loopScope, currentReturnType);
        if (node.test) visitNode(node.test, loopScope, currentReturnType);
        if (node.update) visitNode(node.update, loopScope, currentReturnType);
        for (const stmt of node.body ?? []) {
          visitNode(stmt, loopScope, currentReturnType);
        }
        return 'void';
      }

      case 'ReturnStatement': {
        if (node.argument) {
          const argType = visitNode(node.argument, scope, currentReturnType);
          if (currentReturnType === 'void') {
            addError(
              'Void function cannot return a value.',
              'Use "return;" without an expression or change the function return type.',
              node,
            );
          }
          if (argType === 'void') {
            addError(
              'Cannot return a void expression.',
              'Return an integer, float, or character value.',
              node,
            );
          }
        }
        return 'void';
      }

      case 'ExpressionStatement': {
        return visitNode(node.expression, scope, currentReturnType);
      }

      case 'AssignmentExpression': {
        const left = node.left;
        const rightType = visitNode(node.right, scope, currentReturnType);

        if (rightType === 'void') {
          addError(
            'Cannot assign a void expression to a variable.',
            'Assign a valid arithmetic or value-returning expression.',
            node,
          );
        }

        if (left?.type === 'Identifier' && left.name) {
          const sym = scope.resolve(left.name);
          if (!sym) {
            addError(
              `Undeclared variable "${left.name}".`,
              `Declare "${left.name}" before assigning to it (e.g., int ${left.name};).`,
              left,
            );
            return 'unknown';
          }
          if (sym.isConst) {
            addError(
              `Cannot reassign constant variable "${left.name}".`,
              `Remove "const" from "${left.name}" or assign to a mutable variable.`,
              left,
            );
          }
          if (sym.isFunction) {
            addError(
              `Cannot assign to function "${left.name}".`,
              'Assign to a declared variable instead.',
              left,
            );
          }
          return sym.dataType;
        }

        if (left?.type === 'ArrayAccess' && left.name) {
          const sym = scope.resolve(left.name);
          if (!sym) {
            addError(
              `Undeclared array "${left.name}".`,
              `Declare "${left.name}" as an array before indexing it.`,
              left,
            );
          } else if (!sym.isArray) {
            addError(
              `Variable "${left.name}" is not an array and cannot be indexed.`,
              `Declare "${left.name}" with brackets (e.g., int ${left.name}[8];).`,
              left,
            );
          }
          visitNode(left.index, scope, currentReturnType);
          return sym?.dataType ?? 'unknown';
        }

        return 'unknown';
      }

      case 'BinaryExpression': {
        const leftType = visitNode(node.left, scope, currentReturnType);
        const rightType = visitNode(node.right, scope, currentReturnType);

        if (leftType === 'void' || rightType === 'void') {
          addError(
            `Invalid binary operation "${node.operator}" with a void operand.`,
            'Ensure both sides of the operator produce numeric or character values.',
            node,
          );
        }

        if (
          (node.operator === '/' || node.operator === '%') &&
          node.right?.type === 'Literal' &&
          Number(node.right.value) === 0
        ) {
          addError(
            `Division or modulo by zero detected ("${node.operator} 0").`,
            'Use a non-zero divisor to prevent undefined runtime behavior on embedded targets.',
            node,
          );
        }

        if (node.operator === '%' && (leftType === 'float' || rightType === 'float')) {
          addError(
            'Modulo operator "%" requires integer operands.',
            'Use int operands with "%" or replace with floating-point arithmetic.',
            node,
          );
        }

        if (leftType === 'float' || rightType === 'float') return 'float';
        return 'int';
      }

      case 'UnaryExpression': {
        return visitNode(node.operand, scope, currentReturnType);
      }

      case 'UpdateExpression': {
        if (node.operand?.type !== 'Identifier' || !node.operand.name) {
          addError(
            `Operator "${node.operator}" requires a modifiable variable identifier.`,
            `Apply "${node.operator}" to a declared variable (e.g., i++).`,
            node,
          );
          return 'unknown';
        }
        const sym = scope.resolve(node.operand.name);
        if (!sym) {
          addError(
            `Undeclared variable "${node.operand.name}" in "${node.operator}" expression.`,
            `Declare "${node.operand.name}" before modifying it.`,
            node.operand,
          );
          return 'unknown';
        }
        if (sym.isConst) {
          addError(
            `Cannot apply "${node.operator}" to constant variable "${node.operand.name}".`,
            'Remove "const" if the variable needs to change.',
            node,
          );
        }
        return sym.dataType;
      }

      case 'CallExpression': {
        const sym = node.callee ? scope.resolve(node.callee) : null;
        for (const arg of node.arguments ?? []) {
          visitNode(arg, scope, currentReturnType);
        }
        if (!sym) {
          addError(
            `Undeclared function "${node.callee}".`,
            `Define function "${node.callee}" before calling it.`,
            node,
          );
          return 'unknown';
        }
        if (!sym.isFunction) {
          addError(
            `"${node.callee}" is a variable, not a callable function.`,
            'Remove the parentheses or call a declared function.',
            node,
          );
          return 'unknown';
        }
        if (
          sym.paramCount !== undefined &&
          (node.arguments?.length ?? 0) !== sym.paramCount
        ) {
          addError(
            `Function "${node.callee}" expects ${sym.paramCount} argument(s), received ${node.arguments?.length ?? 0}.`,
            `Pass exactly ${sym.paramCount} argument(s) to "${node.callee}".`,
            node,
          );
        }
        return sym.dataType;
      }

      case 'ArrayAccess': {
        const sym = node.name ? scope.resolve(node.name) : null;
        if (!sym) {
          addError(
            `Undeclared array "${node.name}".`,
            `Declare "${node.name}" before indexing it.`,
            node,
          );
        } else if (!sym.isArray) {
          addError(
            `Variable "${node.name}" is not an array.`,
            'Remove "[...]" or declare the variable as an array.',
            node,
          );
        }
        visitNode(node.index, scope, currentReturnType);
        return sym?.dataType ?? 'unknown';
      }

      case 'Identifier': {
        if (node.name) {
          const sym = scope.resolve(node.name);
          if (!sym) {
            addError(
              `Undeclared variable "${node.name}".`,
              `Declare "${node.name}" before using it (e.g., int ${node.name};).`,
              node,
            );
            return 'unknown';
          }
          return sym.dataType;
        }
        return 'unknown';
      }

      case 'Literal': {
        return node.literalType ?? 'int';
      }

      default:
        return 'void';
    }
  }

  visitNode(ast, globalScope, null);
  return errors;
}
