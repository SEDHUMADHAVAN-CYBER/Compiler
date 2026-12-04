"""Three-Address Code (TAC) Intermediate Code Generator."""

from __future__ import annotations

from typing import Dict, List, Optional, Tuple

from .ast_nodes import ASTNode, DeclaredVariable, TACInstruction

BINARY_OP_MAP: Dict[str, str] = {
    "+": "ADD",
    "-": "SUB",
    "*": "MUL",
    "/": "DIV",
    "%": "MOD",
    "==": "EQ",
    "!=": "NEQ",
    "<": "LT",
    ">": "GT",
    "<=": "LTE",
    ">=": "GTE",
    "&&": "AND",
    "||": "OR",
}

OP_SYMBOL_MAP: Dict[str, str] = {v: k for k, v in BINARY_OP_MAP.items()}


def format_tac_instruction(
    op: str,
    result: Optional[str] = None,
    arg1: Optional[str] = None,
    arg2: Optional[str] = None,
    label: Optional[str] = None,
    data_type: Optional[str] = None,
) -> str:
    if op == "ASSIGN":
        return f"{result} = {arg1}"
    if op == "NEG":
        return f"{result} = -{arg1}"
    if op == "NOT":
        return f"{result} = !{arg1}"
    if op == "LABEL":
        return f"{label}:"
    if op == "GOTO":
        return f"goto {label}"
    if op == "IF_FALSE":
        return f"ifFalse {arg1} goto {label}"
    if op == "IF_TRUE":
        return f"ifTrue {arg1} goto {label}"
    if op == "RETURN":
        return f"return {arg1}" if arg1 is not None else "return"
    if op == "PARAM":
        return f"param {arg1}"
    if op == "CALL":
        return f"{result} = call {arg1}, {arg2 or '0'}" if result else f"call {arg1}, {arg2 or '0'}"
    if op == "FUNC_BEGIN":
        return f"func_begin {label}"
    if op == "FUNC_END":
        return f"func_end {label}"
    if op == "ARRAY_LOAD":
        return f"{result} = {arg1}[{arg2}]"
    if op == "ARRAY_STORE":
        return f"{result}[{arg1}] = {arg2}"
    if op == "DECL":
        return f"decl {data_type or 'int'} {result}"
    sym = OP_SYMBOL_MAP.get(op, op)
    return f"{result} = {arg1} {sym} {arg2}"


def generate_intermediate_code(ast: ASTNode) -> Tuple[List[TACInstruction], List[DeclaredVariable]]:
    instructions: List[TACInstruction] = []
    declared_vars: List[DeclaredVariable] = []
    temp_counter = 1
    label_counter = 1
    id_counter = 1

    def new_temp() -> str:
        nonlocal temp_counter
        t = f"t{temp_counter}"
        temp_counter += 1
        return t

    def new_label() -> str:
        nonlocal label_counter
        lbl = f"L{label_counter}"
        label_counter += 1
        return lbl

    def emit(
        op: str,
        result: Optional[str] = None,
        arg1: Optional[str] = None,
        arg2: Optional[str] = None,
        label: Optional[str] = None,
        data_type: Optional[str] = None,
        source_line: Optional[int] = None,
        has_side_effect: bool = False,
    ) -> TACInstruction:
        nonlocal id_counter
        text = format_tac_instruction(op, result, arg1, arg2, label, data_type)
        inst = TACInstruction(
            id=id_counter,
            op=op,
            text=text,
            result=result,
            arg1=arg1,
            arg2=arg2,
            label=label,
            dataType=data_type,
            sourceLine=source_line,
            hasSideEffect=has_side_effect,
        )
        id_counter += 1
        instructions.append(inst)
        return inst

    def gen_stmt(node: Optional[ASTNode]) -> None:
        if node is None:
            return
        ntype = node.type

        if ntype == "Program":
            for s in node.body or []:
                gen_stmt(s)
        elif ntype == "FunctionDeclaration":
            fn_name = node.name or "main"
            emit("FUNC_BEGIN", label=fn_name, source_line=node.line, has_side_effect=True)
            for p in node.params or []:
                declared_vars.append(DeclaredVariable(str(p["name"]), str(p["dataType"]), False, None, int(p["line"])))
            for s in node.body or []:
                gen_stmt(s)
            emit("FUNC_END", label=fn_name, source_line=node.line, has_side_effect=True)
        elif ntype == "BlockStatement":
            for s in node.body or []:
                gen_stmt(s)
        elif ntype == "VariableDeclaration":
            for decl in node.declarations or []:
                if decl.name:
                    declared_vars.append(
                        DeclaredVariable(
                            name=decl.name,
                            dataType=decl.dataType or node.dataType or "int",
                            isConst=bool(decl.isConst),
                            arraySize=decl.arraySize,
                            line=decl.line,
                        )
                    )
                if decl.init is not None and decl.name:
                    rhs = gen_expr(decl.init)
                    emit("ASSIGN", result=decl.name, arg1=rhs, source_line=decl.line)
        elif ntype == "ExpressionStatement":
            if node.expression:
                gen_expr(node.expression)
        elif ntype == "IfStatement":
            cond = gen_expr(node.condition)
            if node.alternate:
                else_lbl, end_lbl = new_label(), new_label()
                emit("IF_FALSE", arg1=cond, label=else_lbl, source_line=node.line, has_side_effect=True)
                gen_stmt(node.consequent)
                emit("GOTO", label=end_lbl, source_line=node.line, has_side_effect=True)
                emit("LABEL", label=else_lbl, source_line=node.line, has_side_effect=True)
                gen_stmt(node.alternate)
                emit("LABEL", label=end_lbl, source_line=node.line, has_side_effect=True)
            else:
                end_lbl = new_label()
                emit("IF_FALSE", arg1=cond, label=end_lbl, source_line=node.line, has_side_effect=True)
                gen_stmt(node.consequent)
                emit("LABEL", label=end_lbl, source_line=node.line, has_side_effect=True)
        elif ntype == "WhileStatement":
            start_lbl, end_lbl = new_label(), new_label()
            emit("LABEL", label=start_lbl, source_line=node.line, has_side_effect=True)
            cond = gen_expr(node.condition)
            emit("IF_FALSE", arg1=cond, label=end_lbl, source_line=node.line, has_side_effect=True)
            for s in node.body or []:
                gen_stmt(s)
            emit("GOTO", label=start_lbl, source_line=node.line, has_side_effect=True)
            emit("LABEL", label=end_lbl, source_line=node.line, has_side_effect=True)
        elif ntype == "ForStatement":
            if node.init:
                if node.init.type == "VariableDeclaration":
                    gen_stmt(node.init)
                else:
                    gen_expr(node.init)
            start_lbl, end_lbl = new_label(), new_label()
            emit("LABEL", label=start_lbl, source_line=node.line, has_side_effect=True)
            if node.test:
                cond = gen_expr(node.test)
                emit("IF_FALSE", arg1=cond, label=end_lbl, source_line=node.line, has_side_effect=True)
            for s in node.body or []:
                gen_stmt(s)
            if node.update:
                gen_expr(node.update)
            emit("GOTO", label=start_lbl, source_line=node.line, has_side_effect=True)
            emit("LABEL", label=end_lbl, source_line=node.line, has_side_effect=True)
        elif ntype == "ReturnStatement":
            val = gen_expr(node.argument) if node.argument is not None else None
            emit("RETURN", arg1=val, source_line=node.line, has_side_effect=True)

    def gen_expr(node: Optional[ASTNode]) -> str:
        if node is None:
            return "0"
        ntype = node.type
        if ntype == "Literal":
            return str(node.value)
        if ntype == "Identifier":
            return node.name or ""
        if ntype == "AssignmentExpression":
            rhs = gen_expr(node.right)
            if node.left and node.left.type == "ArrayAccess" and node.left.name:
                idx = gen_expr(node.left.index)
                emit("ARRAY_STORE", result=node.left.name, arg1=idx, arg2=rhs, source_line=node.line, has_side_effect=True)
                return rhs
            target = node.left.name if node.left and node.left.name else ""
            emit("ASSIGN", result=target, arg1=rhs, source_line=node.line)
            return target
        if ntype == "BinaryExpression":
            la = gen_expr(node.left)
            ra = gen_expr(node.right)
            op = BINARY_OP_MAP.get(node.operator or "+", "ADD")
            temp = new_temp()
            emit(op, result=temp, arg1=la, arg2=ra, source_line=node.line)
            return temp
        if ntype == "UnaryExpression":
            oa = gen_expr(node.operand)
            if node.operator == "+":
                return oa
            temp = new_temp()
            emit("NOT" if node.operator == "!" else "NEG", result=temp, arg1=oa, source_line=node.line)
            return temp
        if ntype == "UpdateExpression":
            var_name = node.operand.name if node.operand and node.operand.name else ""
            op = "ADD" if node.operator == "++" else "SUB"
            if node.prefix:
                temp = new_temp()
                emit(op, result=temp, arg1=var_name, arg2="1", source_line=node.line)
                emit("ASSIGN", result=var_name, arg1=temp, source_line=node.line)
                return var_name
            old_val = new_temp()
            emit("ASSIGN", result=old_val, arg1=var_name, source_line=node.line)
            updated = new_temp()
            emit(op, result=updated, arg1=var_name, arg2="1", source_line=node.line)
            emit("ASSIGN", result=var_name, arg1=updated, source_line=node.line)
            return old_val
        if ntype == "ArrayAccess":
            idx = gen_expr(node.index)
            temp = new_temp()
            emit("ARRAY_LOAD", result=temp, arg1=node.name or "", arg2=idx, source_line=node.line)
            return temp
        if ntype == "CallExpression":
            vals = [gen_expr(a) for a in (node.arguments or [])]
            for v in vals:
                emit("PARAM", arg1=v, source_line=node.line, has_side_effect=True)
            temp = new_temp()
            emit("CALL", result=temp, arg1=node.callee or "", arg2=str(len(vals)), source_line=node.line, has_side_effect=True)
            return temp
        return "0"

    gen_stmt(ast)
    return instructions, declared_vars
