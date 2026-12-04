"""Recursive Descent Parser and AST Generator for Embedded C-subset."""

from __future__ import annotations

from typing import Dict, List, Optional, Tuple

from .ast_nodes import ASTNode, CompilerError, Token

TYPE_KEYWORDS = {"int", "float", "char", "void"}


class RecursiveDescentParser:
    def __init__(self, tokens: List[Token]) -> None:
        self.tokens = tokens
        self.pos = 0
        self.errors: List[CompilerError] = []

    def _peek(self, offset: int = 0) -> Optional[Token]:
        idx = self.pos + offset
        return self.tokens[idx] if 0 <= idx < len(self.tokens) else None

    def _previous(self) -> Optional[Token]:
        return self.tokens[self.pos - 1] if self.pos > 0 else None

    def _is_at_end(self) -> bool:
        return self.pos >= len(self.tokens)

    def _advance(self) -> Optional[Token]:
        if not self._is_at_end():
            tok = self.tokens[self.pos]
            self.pos += 1
            return tok
        return None

    def _check_value(self, val: str) -> bool:
        tok = self._peek()
        return tok is not None and tok.value == val

    def _check_type(self, tok_type: str) -> bool:
        tok = self._peek()
        return tok is not None and tok.type == tok_type

    def _match_values(self, *vals: str) -> Optional[Token]:
        tok = self._peek()
        if tok and tok.value in vals:
            self.pos += 1
            return tok
        return None

    def _add_error(
        self, description: str, suggestion: str, token: Optional[Token] = None
    ) -> None:
        ref = token or self._peek() or self._previous()
        self.errors.append(
            CompilerError(
                type="SyntaxError",
                phase="syntax",
                description=description,
                line=ref.line if ref else 1,
                column=ref.column if ref else 1,
                suggestion=suggestion,
            )
        )

    def _expect_value(
        self, val: str, description: str, suggestion: str
    ) -> Optional[Token]:
        if self._check_value(val):
            return self._advance()
        prev = self._previous()
        cur = self._peek()
        if val == ";" and prev is not None:
            self.errors.append(
                CompilerError(
                    type="SyntaxError",
                    phase="syntax",
                    description=description,
                    line=prev.line,
                    column=prev.column + len(prev.value),
                    suggestion=suggestion,
                )
            )
            return None
        self._add_error(description, suggestion, cur or prev)
        return None

    def _synchronize(self) -> None:
        while not self._is_at_end():
            prev = self._previous()
            if prev and prev.value == ";":
                return
            cur = self._peek()
            if cur is None:
                return
            if cur.value in ("}", "if", "while", "for", "return", "const") or cur.value in TYPE_KEYWORDS:
                return
            self._advance()

    def _is_type_start(self) -> bool:
        tok = self._peek()
        return tok is not None and (tok.value == "const" or tok.value in TYPE_KEYWORDS)

    def parse(self) -> Tuple[Optional[ASTNode], List[CompilerError]]:
        if not self.tokens:
            return ASTNode(type="Program", line=1, column=1, body=[]), []

        body: List[ASTNode] = []
        while not self._is_at_end():
            cur = self._peek()
            if cur and cur.value == "}":
                self._add_error(
                    'Unexpected closing brace "}" with no matching opening brace "{".',
                    'Remove the extra "}" or add the missing opening "{".',
                    cur,
                )
                self._advance()
                continue
            stmt = self._parse_top_level()
            if stmt is not None:
                body.append(stmt)
            elif not self._is_at_end():
                self._advance()

        program = ASTNode(type="Program", line=1, column=1, body=body)
        return (program if not self.errors else None), self.errors

    def _parse_top_level(self) -> Optional[ASTNode]:
        t0, t1, t2 = self._peek(0), self._peek(1), self._peek(2)
        if t0 and t0.value in TYPE_KEYWORDS and t1 and t1.type == "IDENTIFIER" and t2 and t2.value == "(":
            return self._parse_function_declaration()
        return self._parse_statement()

    def _parse_function_declaration(self) -> Optional[ASTNode]:
        type_tok = self._advance()
        name_tok = self._advance()
        assert type_tok and name_tok
        self._expect_value("(", 'Expected "(" after function name.', 'Add "()" after the function name.')

        params: List[Dict[str, object]] = []
        if not self._check_value(")") and not self._is_at_end():
            if self._check_value("void") and (self._peek(1) and self._peek(1).value == ")"):
                self._advance()
            else:
                while True:
                    p_type = self._peek()
                    if not p_type or p_type.value not in TYPE_KEYWORDS:
                        self._add_error(
                            f'Expected parameter type, found "{p_type.value if p_type else "EOF"}".',
                            "Specify int, float, or char before the parameter name.",
                            p_type,
                        )
                        break
                    self._advance()
                    p_name = self._peek()
                    if not p_name or p_name.type != "IDENTIFIER":
                        self._add_error(
                            f'Expected parameter name after "{p_type.value}".',
                            "Provide a valid identifier for the parameter.",
                            p_name,
                        )
                        break
                    self._advance()
                    params.append(
                        {
                            "name": p_name.value,
                            "dataType": p_type.value,
                            "line": p_name.line,
                            "column": p_name.column,
                        }
                    )
                    if not self._match_values(","):
                        break

        self._expect_value(
            ")",
            'Missing closing parenthesis ")" in function parameter list.',
            'Add ")" to close the parameter list.',
        )
        block = self._parse_block()
        return ASTNode(
            type="FunctionDeclaration",
            name=name_tok.value,
            dataType=type_tok.value,
            params=params,
            body=block.body if block else [],
            line=type_tok.line,
            column=type_tok.column,
        )

    def _parse_statement(self) -> Optional[ASTNode]:
        tok = self._peek()
        if tok is None:
            return None
        if tok.value == ";":
            self._advance()
            return ASTNode(type="EmptyStatement", line=tok.line, column=tok.column)
        if tok.value == "{":
            return self._parse_block()
        if self._is_type_start():
            return self._parse_variable_declaration(expect_semicolon=True)
        if tok.value == "if":
            return self._parse_if_statement()
        if tok.value == "while":
            return self._parse_while_statement()
        if tok.value == "for":
            return self._parse_for_statement()
        if tok.value == "return":
            return self._parse_return_statement()
        return self._parse_expression_statement()

    def _parse_block(self) -> Optional[ASTNode]:
        open_tok = self._expect_value(
            "{", 'Expected opening brace "{" to start block.', 'Add "{" before block statements.'
        )
        if not open_tok:
            return None
        body: List[ASTNode] = []
        while not self._is_at_end() and not self._check_value("}"):
            start_pos = self.pos
            stmt = self._parse_statement()
            if stmt:
                body.append(stmt)
            if self.pos == start_pos and not self._is_at_end():
                self._advance()
        if not self._check_value("}"):
            self._add_error(
                f'Missing closing brace "}}" for block opened at line {open_tok.line}.',
                'Add a matching "}" to close the block.',
                open_tok,
            )
        else:
            self._advance()
        return ASTNode(type="BlockStatement", line=open_tok.line, column=open_tok.column, body=body)

    def _parse_variable_declaration(self, expect_semicolon: bool) -> Optional[ASTNode]:
        start_tok = self._peek()
        assert start_tok
        is_const = False
        if self._check_value("const"):
            is_const = True
            self._advance()
        type_tok = self._peek()
        if not type_tok or type_tok.value not in TYPE_KEYWORDS:
            self._add_error(
                f'Expected data type after "const", found "{type_tok.value if type_tok else "EOF"}".',
                'Specify a valid type such as "const int MAX = 10;".',
                type_tok,
            )
            self._synchronize()
            return None
        self._advance()

        declarations: List[ASTNode] = []
        while True:
            id_tok = self._peek()
            if not id_tok or id_tok.type != "IDENTIFIER":
                self._add_error(
                    f'Expected variable name after "{type_tok.value}".',
                    "Provide a valid variable identifier (e.g., int a;).",
                    id_tok,
                )
                self._synchronize()
                return None
            self._advance()

            array_size: Optional[int] = None
            if self._match_values("["):
                size_tok = self._peek()
                if not size_tok or size_tok.type != "INTEGER_CONSTANT":
                    self._add_error(
                        "Array declaration requires an integer constant size.",
                        "Specify a positive integer length inside brackets (e.g., int buf[8];).",
                        size_tok,
                    )
                else:
                    array_size = int(size_tok.value)
                    self._advance()
                self._expect_value("]", 'Missing closing bracket "]" in array declaration.', 'Add "]".')

            init_expr: Optional[ASTNode] = None
            if self._match_values("="):
                init_expr = self._parse_expression()
                if init_expr is None:
                    self._add_error(
                        f'Expected initializer expression after "=" for "{id_tok.value}".',
                        f"Provide a value after '=', e.g., {id_tok.value} = 0;",
                    )

            declarations.append(
                ASTNode(
                    type="VariableDeclarator",
                    name=id_tok.value,
                    dataType=type_tok.value,
                    isConst=is_const,
                    arraySize=array_size,
                    init=init_expr,
                    line=id_tok.line,
                    column=id_tok.column,
                )
            )
            if not self._match_values(","):
                break

        if expect_semicolon:
            self._expect_value(
                ";",
                'Missing semicolon ";" at the end of variable declaration.',
                'Add ";" at the end of the declaration.',
            )

        return ASTNode(
            type="VariableDeclaration",
            dataType=type_tok.value,
            isConst=is_const,
            declarations=declarations,
            line=start_tok.line,
            column=start_tok.column,
        )

    def _parse_if_statement(self) -> ASTNode:
        if_tok = self._advance()
        assert if_tok
        self._expect_value("(", 'Expected "(" after "if".', "Use: if (condition) { ... }")
        cond = self._parse_expression()
        if cond is None:
            self._add_error('Missing condition expression inside "if (...)".', "Add a comparison like a < b.")
        self._expect_value(")", 'Missing closing parenthesis ")" after if-condition.', 'Add ")".')
        consequent = self._parse_statement()
        alternate = self._parse_statement() if self._match_values("else") else None
        return ASTNode(
            type="IfStatement",
            condition=cond,
            consequent=consequent,
            alternate=alternate,
            line=if_tok.line,
            column=if_tok.column,
        )

    def _parse_while_statement(self) -> ASTNode:
        while_tok = self._advance()
        assert while_tok
        self._expect_value("(", 'Expected "(" after "while".', "Use: while (condition) { ... }")
        cond = self._parse_expression()
        if cond is None:
            self._add_error('Missing condition inside "while (...)".', "Add a loop condition such as i < 5.")
        self._expect_value(")", 'Missing closing parenthesis ")" after while-condition.', 'Add ")".')
        body_stmt = self._parse_statement()
        return ASTNode(
            type="WhileStatement",
            condition=cond,
            body=[body_stmt] if body_stmt else [],
            line=while_tok.line,
            column=while_tok.column,
        )

    def _parse_for_statement(self) -> ASTNode:
        for_tok = self._advance()
        assert for_tok
        self._expect_value("(", 'Expected "(" after "for".', "Use: for (i = 0; i < 5; i = i + 1) { ... }")
        init_node: Optional[ASTNode] = None
        if not self._check_value(";"):
            init_node = (
                self._parse_variable_declaration(expect_semicolon=False)
                if self._is_type_start()
                else self._parse_expression()
            )
        self._expect_value(";", 'Expected ";" after for-loop initializer.', 'Add ";".')
        test_node = None if self._check_value(";") else self._parse_expression()
        self._expect_value(";", 'Expected ";" after for-loop condition.', 'Add ";".')
        update_node = None if self._check_value(")") else self._parse_expression()
        self._expect_value(")", 'Missing closing parenthesis ")" in for-loop header.', 'Add ")".')
        body_stmt = self._parse_statement()
        return ASTNode(
            type="ForStatement",
            init=init_node,
            test=test_node,
            update=update_node,
            body=[body_stmt] if body_stmt else [],
            line=for_tok.line,
            column=for_tok.column,
        )

    def _parse_return_statement(self) -> ASTNode:
        ret_tok = self._advance()
        assert ret_tok
        arg: Optional[ASTNode] = None
        if not self._check_value(";") and not self._is_at_end() and not self._check_value("}"):
            arg = self._parse_expression()
        self._expect_value(
            ";",
            'Missing semicolon ";" after return statement.',
            'Terminate the return statement with ";".',
        )
        return ASTNode(type="ReturnStatement", argument=arg, line=ret_tok.line, column=ret_tok.column)

    def _parse_expression_statement(self) -> Optional[ASTNode]:
        start_tok = self._peek()
        assert start_tok
        expr = self._parse_expression()
        if expr is None:
            self._add_error(
                f'Unexpected token "{start_tok.value}" where a statement was expected.',
                "Check statement syntax or remove the unexpected token.",
                start_tok,
            )
            self._synchronize()
            return None
        self._expect_value(
            ";",
            f'Missing semicolon ";" after statement on line {start_tok.line}.',
            'Add a semicolon ";" at the end of the statement.',
        )
        return ASTNode(
            type="ExpressionStatement", expression=expr, line=start_tok.line, column=start_tok.column
        )

    def _parse_expression(self) -> Optional[ASTNode]:
        return self._parse_assignment()

    def _parse_assignment(self) -> Optional[ASTNode]:
        left = self._parse_logical_or()
        if left is None:
            return None
        if self._check_value("="):
            op_tok = self._advance()
            assert op_tok
            right = self._parse_assignment()
            if right is None:
                self._add_error('Expected expression on right-hand side of "=".', "Provide a value after '='.", op_tok)
                return left
            if left.type not in ("Identifier", "ArrayAccess"):
                self._add_error(
                    "Invalid left-hand side in assignment expression.",
                    "Assign only to a declared variable or array element.",
                    op_tok,
                )
            return ASTNode(
                type="AssignmentExpression",
                operator="=",
                left=left,
                right=right,
                line=op_tok.line,
                column=op_tok.column,
            )
        return left

    def _parse_binary_left(self, next_fn, ops: Tuple[str, ...]) -> Optional[ASTNode]:
        node = next_fn()
        while node is not None and any(self._check_value(op) for op in ops):
            op_tok = self._advance()
            assert op_tok
            right = next_fn()
            if right is None:
                self._add_error(
                    f'Expected right operand after "{op_tok.value}".',
                    f'Provide an expression after "{op_tok.value}".',
                    op_tok,
                )
                return node
            node = ASTNode(
                type="BinaryExpression",
                operator=op_tok.value,
                left=node,
                right=right,
                line=op_tok.line,
                column=op_tok.column,
            )
        return node

    def _parse_logical_or(self) -> Optional[ASTNode]:
        return self._parse_binary_left(self._parse_logical_and, ("||",))

    def _parse_logical_and(self) -> Optional[ASTNode]:
        return self._parse_binary_left(self._parse_equality, ("&&",))

    def _parse_equality(self) -> Optional[ASTNode]:
        return self._parse_binary_left(self._parse_relational, ("==", "!="))

    def _parse_relational(self) -> Optional[ASTNode]:
        return self._parse_binary_left(self._parse_additive, ("<", ">", "<=", ">="))

    def _parse_additive(self) -> Optional[ASTNode]:
        return self._parse_binary_left(self._parse_multiplicative, ("+", "-"))

    def _parse_multiplicative(self) -> Optional[ASTNode]:
        return self._parse_binary_left(self._parse_unary, ("*", "/", "%"))

    def _parse_unary(self) -> Optional[ASTNode]:
        if self._check_value("++") or self._check_value("--"):
            op_tok = self._advance()
            assert op_tok
            operand = self._parse_unary()
            if operand is None:
                self._add_error(f'Expected variable after "{op_tok.value}".', "Provide an identifier.", op_tok)
                return None
            return ASTNode(
                type="UpdateExpression",
                operator=op_tok.value,
                operand=operand,
                prefix=True,
                line=op_tok.line,
                column=op_tok.column,
            )
        if self._check_value("-") or self._check_value("+") or self._check_value("!"):
            op_tok = self._advance()
            assert op_tok
            operand = self._parse_unary()
            if operand is None:
                self._add_error(f'Expected operand after unary "{op_tok.value}".', "Provide an expression.", op_tok)
                return None
            return ASTNode(
                type="UnaryExpression",
                operator=op_tok.value,
                operand=operand,
                prefix=True,
                line=op_tok.line,
                column=op_tok.column,
            )
        return self._parse_postfix()

    def _parse_postfix(self) -> Optional[ASTNode]:
        node = self._parse_primary()
        if node is None:
            return None
        while True:
            if self._check_value("++") or self._check_value("--"):
                op_tok = self._advance()
                assert op_tok
                node = ASTNode(
                    type="UpdateExpression",
                    operator=op_tok.value,
                    operand=node,
                    prefix=False,
                    line=op_tok.line,
                    column=op_tok.column,
                )
            elif node.type == "Identifier" and self._check_value("("):
                open_tok = self._advance()
                assert open_tok
                args: List[ASTNode] = []
                if not self._check_value(")") and not self._is_at_end():
                    while True:
                        arg = self._parse_expression()
                        if arg:
                            args.append(arg)
                        if not self._match_values(","):
                            break
                self._expect_value(")", 'Missing closing parenthesis ")" in function call.', 'Add ")".')
                node = ASTNode(
                    type="CallExpression",
                    callee=node.name,
                    arguments=args,
                    line=open_tok.line,
                    column=open_tok.column,
                )
            elif node.type == "Identifier" and self._check_value("["):
                open_tok = self._advance()
                assert open_tok
                idx_expr = self._parse_expression()
                if idx_expr is None:
                    self._add_error('Missing array index inside "[...]".', "Provide an index such as arr[0].", open_tok)
                self._expect_value("]", 'Missing closing bracket "]" in array access.', 'Add "]".')
                node = ASTNode(
                    type="ArrayAccess",
                    name=node.name,
                    index=idx_expr,
                    line=open_tok.line,
                    column=open_tok.column,
                )
            else:
                break
        return node

    def _parse_primary(self) -> Optional[ASTNode]:
        tok = self._peek()
        if tok is None:
            return None
        if self._check_type("INTEGER_CONSTANT"):
            self._advance()
            return ASTNode(type="Literal", literalType="int", value=int(tok.value), line=tok.line, column=tok.column)
        if self._check_type("FLOAT_CONSTANT"):
            self._advance()
            return ASTNode(type="Literal", literalType="float", value=float(tok.value), line=tok.line, column=tok.column)
        if self._check_type("CHAR_CONSTANT"):
            self._advance()
            return ASTNode(type="Literal", literalType="char", value=tok.value, line=tok.line, column=tok.column)
        if self._check_type("IDENTIFIER"):
            self._advance()
            return ASTNode(type="Identifier", name=tok.value, line=tok.line, column=tok.column)
        if self._check_value("("):
            open_tok = self._advance()
            assert open_tok
            expr = self._parse_expression()
            if expr is None:
                self._add_error('Empty or invalid expression inside "(...)".', "Provide an expression.", open_tok)
            if not self._check_value(")"):
                self._add_error(
                    f'Unmatched opening parenthesis "(" from line {open_tok.line}.',
                    'Add a matching closing parenthesis ")".',
                    open_tok,
                )
            else:
                self._advance()
            return expr
        return None


def parse(tokens: List[Token]) -> Tuple[Optional[ASTNode], List[CompilerError]]:
    return RecursiveDescentParser(tokens).parse()
