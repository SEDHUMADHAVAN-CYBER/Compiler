"""Curated Embedded C-subset Example Program Library for the Python backend."""

from __future__ import annotations

from typing import Any, Dict, List

EXAMPLE_PROGRAMS: List[Dict[str, Any]] = [
    {
        "id": "basic-arithmetic",
        "title": "Basic Arithmetic",
        "filename": "basic_arithmetic.c",
        "category": "Arithmetic",
        "description": "Demonstrates variable declarations, integer assignments, addition lowering to TAC, and register allocation.",
        "expectedHighlights": ["Generates clean TAC with temporary collapse", "Maps arithmetic to LOAD / ADD / STORE"],
        "code": "int a, b, c;\na = 10;\nb = 20;\nc = a + b;\nreturn c;",
    },
    {
        "id": "constant-folding",
        "title": "Constant Folding & Strength Reduction",
        "filename": "constant_folding.c",
        "category": "Optimization",
        "description": "Evaluates compile-time constant addition (10 + 20 -> 30) and replaces a * 2 with a + a.",
        "expectedHighlights": ["Rule 2: Constant Folding", "Rule 7: Strength Reduction"],
        "code": "int a, b;\na = 10 + 20;\nb = a * 2;\nreturn b;",
    },
    {
        "id": "peephole-optimization",
        "title": "Peephole Algebraic Identities",
        "filename": "peephole_identities.c",
        "category": "Optimization",
        "description": "Removes additive identity (+ 0) and collapses single-use temporaries.",
        "expectedHighlights": ["Rule 3: Algebraic Simplification (a + 0 -> a)"],
        "code": "int a, b;\na = 10;\nb = a + 0;\nreturn b;",
    },
    {
        "id": "dead-code-elimination",
        "title": "Dead-Code Elimination",
        "filename": "dead_code_demo.c",
        "category": "Dead Code",
        "description": "Demonstrates backward liveness analysis eliminating unused assignments (b, c).",
        "expectedHighlights": ["Eliminates b = 20 and c = 30", "Flags unused variables b and c"],
        "code": "int a, b, c;\na = 10;\nb = 20;\nc = 30;\na = a + 5;\nreturn a;",
    },
    {
        "id": "conditional-statement",
        "title": "Conditional Branching (if)",
        "filename": "conditional_branch.c",
        "category": "Control Flow",
        "description": "Compiles relational comparison and conditional branch with labels and conditional jump instructions.",
        "expectedHighlights": ["Emits relational comparison and ifFalse jump", "Preserves live variables across branches"],
        "code": "int a, b;\na = 10;\nb = 20;\n\nif (a < b) {\n    a = a + 5;\n}\n\nreturn a;",
    },
    {
        "id": "loop-statement",
        "title": "Loop Accumulation (while)",
        "filename": "while_loop.c",
        "category": "Control Flow",
        "description": "Lowers a while-loop into entry/exit labels, back-edge jumps, and liveness-safe accumulation.",
        "expectedHighlights": ["Generates L1/L2 loop with back-edge goto", "Preserves loop-carried liveness"],
        "code": "int i, sum;\ni = 0;\nsum = 0;\n\nwhile (i < 5) {\n    sum = sum + i;\n    i = i + 1;\n}\n\nreturn sum;",
    },
]
