"""Comprehensive unit test suite for the Python EmbedCC Mini Compiler engine."""

from __future__ import annotations

import math
import os
import sys
import unittest
from pathlib import Path
from typing import Any, Dict, List, Optional

# Ensure backend directory is importable
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.compiler.lexer import tokenize
from app.compiler.parser import parse
from app.compiler.semantic import analyze_semantics
from app.compiler.intermediate import generate_intermediate_code
from app.compiler.peephole import run_peephole_optimization
from app.compiler.dead_code import run_dead_code_elimination
from app.compiler.target_generator import generate_target_code
from app.services.compiler_service import compile_source
from app.services.examples import EXAMPLE_PROGRAMS


def execute_tac_vm(instructions: List[Dict[str, Any]], max_steps: int = 5000) -> Optional[float]:
    """Deterministic TAC reference VM used strictly in tests to prove semantic preservation."""
    env: Dict[str, float] = {}
    labels = {inst["label"]: idx for idx, inst in enumerate(instructions) if inst["op"] == "LABEL" and inst.get("label")}

    def val(operand: Optional[str]) -> float:
        if operand is None:
            return 0.0
        try:
            return float(operand)
        except ValueError:
            return env.get(operand, 0.0)

    pc = 0
    steps = 0
    while 0 <= pc < len(instructions):
        steps += 1
        if steps > max_steps:
            raise RuntimeError("TAC VM exceeded step limit")
        inst = instructions[pc]
        op = inst["op"]
        if op == "LABEL":
            pc += 1
        elif op == "GOTO":
            pc = labels[inst["label"]]
        elif op == "IF_FALSE":
            pc = labels[inst["label"]] if val(inst.get("arg1")) == 0 else pc + 1
        elif op == "IF_TRUE":
            pc = labels[inst["label"]] if val(inst.get("arg1")) != 0 else pc + 1
        elif op == "RETURN":
            return val(inst.get("arg1"))
        elif op == "ASSIGN":
            env[inst["result"]] = val(inst.get("arg1"))
            pc += 1
        elif op == "NEG":
            env[inst["result"]] = -val(inst.get("arg1"))
            pc += 1
        elif op == "NOT":
            env[inst["result"]] = 1.0 if val(inst.get("arg1")) == 0 else 0.0
            pc += 1
        else:
            a, b = val(inst.get("arg1")), val(inst.get("arg2"))
            if op == "ADD":
                res = a + b
            elif op == "SUB":
                res = a - b
            elif op == "MUL":
                res = a * b
            elif op == "DIV":
                res = math.trunc(a / b)
            elif op == "MOD":
                res = int(a) % int(b)
            elif op == "EQ":
                res = 1.0 if a == b else 0.0
            elif op == "NEQ":
                res = 1.0 if a != b else 0.0
            elif op == "LT":
                res = 1.0 if a < b else 0.0
            elif op == "GT":
                res = 1.0 if a > b else 0.0
            elif op == "LTE":
                res = 1.0 if a <= b else 0.0
            elif op == "GTE":
                res = 1.0 if a >= b else 0.0
            elif op == "AND":
                res = 1.0 if (a != 0 and b != 0) else 0.0
            elif op == "OR":
                res = 1.0 if (a != 0 or b != 0) else 0.0
            else:
                res = 0.0
            env[inst["result"]] = res
            pc += 1
    return None


class TestPythonMiniCompiler(unittest.TestCase):
    def test_01_token_recognition(self) -> None:
        src = "const int x = 42;\nfloat f = 2.5;\nchar c = 'Z';\nif (x >= 10) { x++; }"
        tokens, errors = tokenize(src)
        self.assertEqual(len(errors), 0)
        self.assertEqual([t.value for t in tokens if t.type == "KEYWORD"], ["const", "int", "float", "char", "if"])
        self.assertEqual([t.value for t in tokens if t.type == "INTEGER_CONSTANT"], ["42", "10"])
        self.assertEqual([t.value for t in tokens if t.type == "FLOAT_CONSTANT"], ["2.5"])
        self.assertEqual([t.value for t in tokens if t.type == "CHAR_CONSTANT"], ["'Z'"])

    def test_02_invalid_tokens(self) -> None:
        _, e1 = tokenize("int a = 10 @ 2;")
        self.assertTrue(len(e1) > 0 and e1[0].type == "LexicalError")
        _, e2 = tokenize("int 9var = 1;")
        self.assertTrue(len(e2) > 0 and e2[0].type == "LexicalError")
        _, e3 = tokenize("char c = 'x;")
        self.assertTrue(len(e3) > 0 and e3[0].type == "LexicalError")

    def test_03_syntax_validation(self) -> None:
        r1 = compile_source("int a;\na = 10\nreturn a;")
        self.assertFalse(r1["success"])
        self.assertEqual(r1["failedPhase"], "syntax")
        self.assertEqual(r1["intermediate_code"], [])

        r2 = compile_source("int a; a = 1; if (a < 5) { a = 2;")
        self.assertFalse(r2["success"])
        self.assertEqual(r2["failedPhase"], "syntax")

        r3 = compile_source("int a; a = (1 + 2;")
        self.assertFalse(r3["success"])
        self.assertEqual(r3["failedPhase"], "syntax")

    def test_04_ast_and_expression_precedence(self) -> None:
        tokens, _ = tokenize("int a, b, c; c = a + b * 2;")
        ast, errors = parse(tokens)
        self.assertEqual(len(errors), 0)
        assert ast is not None
        rhs = ast.body[1].expression.right
        self.assertEqual(rhs.operator, "+")
        self.assertEqual(rhs.right.operator, "*")

    def test_05_semantic_validation(self) -> None:
        self.assertEqual(compile_source("x = 5; return x;")["failedPhase"], "semantic")
        self.assertEqual(compile_source("int a; int a; return a;")["failedPhase"], "semantic")
        self.assertEqual(compile_source("const int k = 1; k = 2; return k;")["failedPhase"], "semantic")
        self.assertEqual(compile_source("int a; a = 10 / 0; return a;")["failedPhase"], "semantic")

    def test_06_intermediate_code_generation(self) -> None:
        tokens, _ = tokenize("int a, b, c; a = 10; b = 20; c = a + b * 2;")
        ast, _ = parse(tokens)
        assert ast is not None
        self.assertEqual(len(analyze_semantics(ast)), 0)
        tac, _ = generate_intermediate_code(ast)
        self.assertEqual([i.text for i in tac], ["a = 10", "b = 20", "t1 = b * 2", "t2 = a + t1", "c = t2"])

    def test_07_peephole_rules_1_to_7(self) -> None:
        src = """
        int a, b, c, d, e;
        a = 10 * 2;
        b = a + 0;
        c = b * 1;
        d = c / 1;
        e = d * 2;
        c = e;
        e = c;
        return e;
        """
        res = compile_source(src)
        self.assertTrue(res["success"])
        rules = {t["ruleName"] for t in res["peephole_report"]["transformations"]}
        self.assertIn("Constant Folding", rules)
        self.assertIn("Algebraic Simplification", rules)
        self.assertIn("Multiplication Simplification", rules)
        self.assertIn("Division Simplification", rules)
        self.assertIn("Strength Reduction", rules)
        self.assertIn("Redundant Assignment Removal", rules)

    def test_08_dead_code_elimination(self) -> None:
        src = "int a, b, c;\na = 10;\nb = 20;\nc = 30;\na = a + 5;\nreturn a;\na = 99;"
        res = compile_source(src)
        self.assertTrue(res["success"])
        self.assertEqual(sorted(res["dead_code_report"]["unusedVariables"]), ["b", "c"])
        live_texts = [i["text"] for i in res["dead_code_eliminated_code"]]
        self.assertFalse(any("b" in t or "c" in t or "99" in t for t in live_texts))
        self.assertGreater(res["optimization"]["reduction_percentage"], 0)

    def test_09_target_code_and_loops(self) -> None:
        src = """
        int i, sum;
        i = 0;
        sum = 0;
        for (i = 0; i < 5; i = i + 1) {
            sum = sum + i;
        }
        return sum;
        """
        res = compile_source(src)
        self.assertTrue(res["success"])
        self.assertFalse(res["target_report"]["isExecutableMachineCode"])
        opcodes = {i["opcode"] for i in res["target_code"]}
        self.assertTrue({"JMP", "JZ", "ADD", "RET"}.issubset(opcodes))

    def test_10_semantic_preservation_across_optimizations(self) -> None:
        programs = [
            "int a, b, c; a = 10; b = 20; c = a + b * 2; return c;",
            "int a, b, c; a = 10 + 20; b = 999; c = a * 2 + 0; return c;",
            "int x, y; y = 12 * 1; x = y; y = x; return x; x = 500;",
            "int a, b; a = 10; b = 20; if (a < b) { a = a + 5; } else { a = 0; } return a;",
            "int i, sum; i = 0; sum = 0; while (i < 5) { sum = sum + i; i = i + 1; } return sum;",
        ]
        for code in programs:
            res = compile_source(code)
            self.assertTrue(res["success"])
            before = execute_tac_vm(res["intermediate_code"])
            after_peep = execute_tac_vm(res["peephole_optimized_code"])
            after_dce = execute_tac_vm(res["dead_code_eliminated_code"])
            self.assertEqual(before, after_peep, f"Peephole altered semantics for: {code}")
            self.assertEqual(before, after_dce, f"DCE altered semantics for: {code}")

        # Empty program and all curated examples
        empty = compile_source("")
        self.assertTrue(empty["success"])
        self.assertEqual(empty["optimization"]["reduction_percentage"], 0.0)
        for ex in EXAMPLE_PROGRAMS:
            self.assertTrue(compile_source(ex["code"])["success"], f"Example failed: {ex['title']}")


if __name__ == "__main__":
    unittest.main()
