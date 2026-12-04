"""Semantic Analyzer for Embedded C-subset with scoped symbol tables."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional

from .ast_nodes import ASTNode, CompilerError


@dataclass
class SymbolEntry:
    name: str
    data_type: str
    is_const: bool
    is_array: bool
    is_function: bool
    param_count: Optional[int] = None
    line: int = 1
    column: int = 1


class Scope:
    def __init__(self, parent: Optional["Scope"] = None) -> None:
        self.symbols: Dict[str, SymbolEntry] = {}
        self.parent = parent

    def define(self, entry: SymbolEntry) -> bool:
        if entry.name in self.symbols:
            return False
        self.symbols[entry.name] = entry
        return True

    def resolve(self, name: str) -> Optional[SymbolEntry]:
        if name in self.symbols:
            return self.symbols[name]
        return self.parent.resolve(name) if self.parent else None


def analyze_semantics(ast: ASTNode) -> List[CompilerError]:
    errors: List[CompilerError] = []
    global_scope = Scope(None)

    def add_error(description: str, suggestion: str, node: Optional[ASTNode] = None) -> None:
        errors.append(
            CompilerError(
                type="SemanticError",
                phase="semantic",
                description=description,
                line=node.line if node else 1,
                column=node.column if node else 1,
                suggestion=suggestion,
            )
        )

    def visit(node: Optional[ASTNode], scope: Scope, return_type: Optional[str]) -> str:
        if node is None:
            return "unknown"

        ntype = node.type

        if ntype == "Program":
            for stmt in node.body or []:
                visit(stmt, scope, return_type)
            return "void"

        if ntype == "FunctionDeclaration":
            fn_name = node.name or ""
            ret_type = node.dataType or "int"
            if not scope.define(
                SymbolEntry(
                    name=fn_name,
                    data_type=ret_type,
                    is_const=False,
                    is_array=False,
                    is_function=True,
                    param_count=len(node.params or []),
                    line=node.line,
                    column=node.column,
                )
            ):
                add_error(f'Duplicate function declaration "{fn_name}".', "Rename or remove duplicate.", node)
            fn_scope = Scope(scope)
            for param in node.params or []:
                p_name = str(param["name"])
                p_type = str(param["dataType"])
                p_node = ASTNode(type="Param", line=int(param["line"]), column=int(param["column"]))
                if p_type == "void":
                    add_error(f'Parameter "{p_name}" cannot have type "void".', "Use int, float, or char.", p_node)
                if not fn_scope.define(
                    SymbolEntry(p_name, p_type, False, False, False, line=p_node.line, column=p_node.column)
                ):
                    add_error(f'Duplicate parameter "{p_name}" in function "{fn_name}".', "Use unique parameter names.", p_node)
            for stmt in node.body or []:
                visit(stmt, fn_scope, ret_type)
            return ret_type

        if ntype == "BlockStatement":
            block_scope = Scope(scope)
            for stmt in node.body or []:
                visit(stmt, block_scope, return_type)
            return "void"

        if ntype == "VariableDeclaration":
            for decl in node.declarations or []:
                var_name = decl.name or ""
                var_type = decl.dataType or node.dataType or "int"
                if var_type == "void":
                    add_error(f'Variable "{var_name}" cannot have type "void".', "Use int, float, or char.", decl)
                if decl.isConst and decl.init is None:
                    add_error(
                        f'Constant variable "{var_name}" must be initialized at declaration.',
                        f"Assign an initial value, e.g., const {var_type} {var_name} = 0;",
                        decl,
                    )
                if decl.arraySize is not None and decl.arraySize <= 0:
                    add_error(f'Array "{var_name}" must have a positive size.', "Use a size > 0.", decl)
                if decl.init is not None:
                    init_type = visit(decl.init, scope, return_type)
                    if init_type == "void":
                        add_error(f'Cannot initialize "{var_name}" with a void expression.', "Use a value expression.", decl)
                if not scope.define(
                    SymbolEntry(
                        name=var_name,
                        data_type=var_type,
                        is_const=bool(decl.isConst),
                        is_array=decl.arraySize is not None,
                        is_function=False,
                        line=decl.line,
                        column=decl.column,
                    )
                ):
                    add_error(
                        f'Duplicate declaration of variable "{var_name}" in the same scope.',
                        f'Remove the redeclaration or rename "{var_name}".',
                        decl,
                    )
            return "void"

        if ntype == "IfStatement":
            visit(node.condition, scope, return_type)
            visit(node.consequent, scope, return_type)
            if node.alternate:
                visit(node.alternate, scope, return_type)
            return "void"

        if ntype == "WhileStatement":
            visit(node.condition, scope, return_type)
            for stmt in node.body or []:
                visit(stmt, scope, return_type)
            return "void"

        if ntype == "ForStatement":
            loop_scope = Scope(scope)
            if node.init:
                visit(node.init, loop_scope, return_type)
            if node.test:
                visit(node.test, loop_scope, return_type)
            if node.update:
                visit(node.update, loop_scope, return_type)
            for stmt in node.body or []:
                visit(stmt, loop_scope, return_type)
            return "void"

        if ntype == "ReturnStatement":
            if node.argument is not None:
                arg_type = visit(node.argument, scope, return_type)
                if return_type == "void":
                    add_error("Void function cannot return a value.", 'Use "return;" or change return type.', node)
                if arg_type == "void":
                    add_error("Cannot return a void expression.", "Return an int, float, or char value.", node)
            return "void"

        if ntype == "ExpressionStatement":
            return visit(node.expression, scope, return_type)

        if ntype == "AssignmentExpression":
            right_type = visit(node.right, scope, return_type)
            if right_type == "void":
                add_error("Cannot assign a void expression.", "Assign a value expression.", node)
            left = node.left
            if left and left.type == "Identifier" and left.name:
                sym = scope.resolve(left.name)
                if sym is None:
                    add_error(f'Undeclared variable "{left.name}".', f"Declare int {left.name}; before assigning.", left)
                    return "unknown"
                if sym.is_const:
                    add_error(f'Cannot reassign constant variable "{left.name}".', 'Remove "const" or use another variable.', left)
                if sym.is_function:
                    add_error(f'Cannot assign to function "{left.name}".', "Assign to a variable instead.", left)
                return sym.data_type
            if left and left.type == "ArrayAccess" and left.name:
                sym = scope.resolve(left.name)
                if sym is None:
                    add_error(f'Undeclared array "{left.name}".', "Declare the array first.", left)
                elif not sym.is_array:
                    add_error(f'Variable "{left.name}" is not an array.', "Declare it with brackets.", left)
                visit(left.index, scope, return_type)
                return sym.data_type if sym else "unknown"
            return "unknown"

        if ntype == "BinaryExpression":
            lt = visit(node.left, scope, return_type)
            rt = visit(node.right, scope, return_type)
            if lt == "void" or rt == "void":
                add_error(f'Invalid binary operation "{node.operator}" with void operand.', "Use numeric operands.", node)
            if (
                node.operator in ("/", "%")
                and node.right
                and node.right.type == "Literal"
                and isinstance(node.right.value, (int, float))
                and node.right.value == 0
            ):
                add_error(
                    f'Division or modulo by zero detected ("{node.operator} 0").',
                    "Use a non-zero divisor to prevent undefined runtime behavior.",
                    node,
                )
            if node.operator == "%" and (lt == "float" or rt == "float"):
                add_error('Modulo operator "%" requires integer operands.', "Use int operands.", node)
            return "float" if (lt == "float" or rt == "float") else "int"

        if ntype == "UnaryExpression":
            return visit(node.operand, scope, return_type)

        if ntype == "UpdateExpression":
            if not node.operand or node.operand.type != "Identifier" or not node.operand.name:
                add_error(f'Operator "{node.operator}" requires a variable identifier.', "Apply to a declared variable.", node)
                return "unknown"
            sym = scope.resolve(node.operand.name)
            if sym is None:
                add_error(f'Undeclared variable "{node.operand.name}".', "Declare it before modifying.", node.operand)
                return "unknown"
            if sym.is_const:
                add_error(f'Cannot modify constant "{node.operand.name}".', 'Remove "const".', node)
            return sym.data_type

        if ntype == "CallExpression":
            for arg in node.arguments or []:
                visit(arg, scope, return_type)
            sym = scope.resolve(node.callee) if node.callee else None
            if sym is None:
                add_error(f'Undeclared function "{node.callee}".', "Define the function first.", node)
                return "unknown"
            if not sym.is_function:
                add_error(f'"{node.callee}" is not a callable function.', "Remove parentheses.", node)
                return "unknown"
            if sym.param_count is not None and len(node.arguments or []) != sym.param_count:
                add_error(
                    f'Function "{node.callee}" expects {sym.param_count} argument(s), received {len(node.arguments or [])}.',
                    f"Pass exactly {sym.param_count} argument(s).",
                    node,
                )
            return sym.data_type

        if ntype == "ArrayAccess":
            sym = scope.resolve(node.name) if node.name else None
            if sym is None:
                add_error(f'Undeclared array "{node.name}".', "Declare the array first.", node)
            elif not sym.is_array:
                add_error(f'Variable "{node.name}" is not an array.', "Remove indexing.", node)
            visit(node.index, scope, return_type)
            return sym.data_type if sym else "unknown"

        if ntype == "Identifier":
            if node.name:
                sym = scope.resolve(node.name)
                if sym is None:
                    add_error(f'Undeclared variable "{node.name}".', f"Declare int {node.name}; before using.", node)
                    return "unknown"
                return sym.data_type
            return "unknown"

        if ntype == "Literal":
            return node.literalType or "int"

        return "void"

    visit(ast, global_scope, None)
    return errors
