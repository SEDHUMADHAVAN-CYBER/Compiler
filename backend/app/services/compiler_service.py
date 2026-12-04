"""Sequential 7-phase compilation pipeline service."""

from __future__ import annotations

import time
from typing import Any, Dict, List

from ..compiler.dead_code import run_dead_code_elimination
from ..compiler.intermediate import generate_intermediate_code
from ..compiler.lexer import tokenize
from ..compiler.parser import parse
from ..compiler.peephole import run_peephole_optimization
from ..compiler.semantic import analyze_semantics
from ..compiler.target_generator import generate_target_code
from ..utils.limits import MAX_SOURCE_LENGTH


def _empty_opt() -> Dict[str, Any]:
    return {
        "original_instructions": 0,
        "peephole_instructions": 0,
        "optimized_instructions": 0,
        "instructions_removed": 0,
        "peephole_removed": 0,
        "dead_code_removed": 0,
        "reduction_percentage": 0.0,
        "techniques_applied": [],
        "filter_scores": {
            "overall_score": 0,
            "peephole_filter_score": 0,
            "dead_code_filter_score": 0,
            "register_efficiency_score": 0,
            "code_compactness_score": 0,
            "grade": "Baseline",
        },
    }


def _compute_filter_scores(
    orig_count: int,
    peep_removed: int,
    peep_transforms: int,
    dce_removed: int,
    unused_vars: int,
    regs_used: int,
    reduction_pct: float,
) -> Dict[str, Any]:
    if orig_count <= 0:
        return _empty_opt()["filter_scores"]
    peephole_score = min(100, round(((peep_removed * 1.2 + peep_transforms * 0.6) / orig_count) * 100))
    dead_code_score = min(100, round(((dce_removed + unused_vars * 0.5) / orig_count) * 100))
    reg_score = max(0, min(100, round((1.0 - max(0, regs_used - 1) / 8.0) * 100)))
    compact_score = min(100, round(50 + reduction_pct * 0.5))
    overall = min(
        100,
        round(40 + reduction_pct * 0.4 + min(100, peep_transforms * 12) * 0.1 + reg_score * 0.1),
    )
    grade = (
        "A+"
        if overall >= 85
        else "A"
        if overall >= 75
        else "B"
        if overall >= 65
        else "C"
        if overall >= 50
        else "Baseline"
    )
    return {
        "overall_score": overall,
        "peephole_filter_score": peephole_score,
        "dead_code_filter_score": dead_code_score,
        "register_efficiency_score": reg_score,
        "code_compactness_score": compact_score,
        "grade": grade,
    }


def _ms(start: float) -> float:
    return round((time.perf_counter() - start) * 1000.0, 2)


def compile_source(source_code: str) -> Dict[str, Any]:
    """Execute all 7 compiler phases sequentially with strict fail-fast semantics."""
    total_start = time.perf_counter()
    stages: List[Dict[str, Any]] = []

    if len(source_code) > MAX_SOURCE_LENGTH:
        return {
            "success": False,
            "failedPhase": "system",
            "executionTimeMs": _ms(total_start),
            "tokens": [],
            "ast": None,
            "intermediate_code": [],
            "peephole_optimized_code": [],
            "peephole_report": None,
            "dead_code_eliminated_code": [],
            "dead_code_report": None,
            "target_code": [],
            "target_report": None,
            "optimization": _empty_opt(),
            "stages": [],
            "errors": [
                {
                    "type": "SystemError",
                    "phase": "system",
                    "description": f"Source code exceeds maximum length of {MAX_SOURCE_LENGTH} characters.",
                    "line": 1,
                    "column": 1,
                    "suggestion": "Reduce program size before compiling.",
                }
            ],
        }

    # Phase 1: Lexical Analysis
    t0 = time.perf_counter()
    tokens, lex_errors = tokenize(source_code)
    lex_ms = _ms(t0)

    if lex_errors:
        stages.extend(
            [
                {"id": "lexical", "label": "Lexical Analysis", "status": "failed", "durationMs": lex_ms, "summary": f"{len(lex_errors)} lexical error(s)"},
                {"id": "syntax", "label": "Syntax Analysis & AST", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "semantic", "label": "Semantic Validation", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "intermediate", "label": "Three-Address Code", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "peephole", "label": "Peephole Optimization", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "dead_code", "label": "Dead-Code Elimination", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "target", "label": "Target Code Generation", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
            ]
        )
        return {
            "success": False,
            "failedPhase": "lexical",
            "executionTimeMs": _ms(total_start),
            "tokens": [t.to_dict() for t in tokens],
            "ast": None,
            "intermediate_code": [],
            "peephole_optimized_code": [],
            "peephole_report": None,
            "dead_code_eliminated_code": [],
            "dead_code_report": None,
            "target_code": [],
            "target_report": None,
            "optimization": _empty_opt(),
            "stages": stages,
            "errors": [e.to_dict() for e in lex_errors],
        }

    stages.append({"id": "lexical", "label": "Lexical Analysis", "status": "passed", "durationMs": lex_ms, "summary": f"{len(tokens)} token(s)"})

    # Phase 2: Syntax Analysis & AST
    t0 = time.perf_counter()
    ast, parse_errors = parse(tokens)
    parse_ms = _ms(t0)

    if parse_errors or ast is None:
        stages.extend(
            [
                {"id": "syntax", "label": "Syntax Analysis & AST", "status": "failed", "durationMs": parse_ms, "summary": f"{len(parse_errors)} syntax error(s)"},
                {"id": "semantic", "label": "Semantic Validation", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "intermediate", "label": "Three-Address Code", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "peephole", "label": "Peephole Optimization", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "dead_code", "label": "Dead-Code Elimination", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "target", "label": "Target Code Generation", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
            ]
        )
        return {
            "success": False,
            "failedPhase": "syntax",
            "executionTimeMs": _ms(total_start),
            "tokens": [t.to_dict() for t in tokens],
            "ast": None,
            "intermediate_code": [],
            "peephole_optimized_code": [],
            "peephole_report": None,
            "dead_code_eliminated_code": [],
            "dead_code_report": None,
            "target_code": [],
            "target_report": None,
            "optimization": _empty_opt(),
            "stages": stages,
            "errors": [e.to_dict() for e in parse_errors],
        }

    stages.append({"id": "syntax", "label": "Syntax Analysis & AST", "status": "passed", "durationMs": parse_ms, "summary": "AST built"})

    # Phase 3: Semantic Validation
    t0 = time.perf_counter()
    sem_errors = analyze_semantics(ast)
    sem_ms = _ms(t0)

    if sem_errors:
        stages.extend(
            [
                {"id": "semantic", "label": "Semantic Validation", "status": "failed", "durationMs": sem_ms, "summary": f"{len(sem_errors)} semantic error(s)"},
                {"id": "intermediate", "label": "Three-Address Code", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "peephole", "label": "Peephole Optimization", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "dead_code", "label": "Dead-Code Elimination", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
                {"id": "target", "label": "Target Code Generation", "status": "skipped", "durationMs": 0, "summary": "Skipped"},
            ]
        )
        return {
            "success": False,
            "failedPhase": "semantic",
            "executionTimeMs": _ms(total_start),
            "tokens": [t.to_dict() for t in tokens],
            "ast": ast.to_dict(),
            "intermediate_code": [],
            "peephole_optimized_code": [],
            "peephole_report": None,
            "dead_code_eliminated_code": [],
            "dead_code_report": None,
            "target_code": [],
            "target_report": None,
            "optimization": _empty_opt(),
            "stages": stages,
            "errors": [e.to_dict() for e in sem_errors],
        }

    stages.append({"id": "semantic", "label": "Semantic Validation", "status": "passed", "durationMs": sem_ms, "summary": "Passed"})

    # Phase 4: Three-Address Code Generation
    t0 = time.perf_counter()
    tac_insts, decl_vars = generate_intermediate_code(ast)
    tac_ms = _ms(t0)
    stages.append({"id": "intermediate", "label": "Three-Address Code", "status": "passed", "durationMs": tac_ms, "summary": f"{len(tac_insts)} instruction(s)"})

    # Phase 5: Peephole Optimization
    t0 = time.perf_counter()
    peep_raw = run_peephole_optimization(tac_insts)
    peep_ms = _ms(t0)
    stages.append({"id": "peephole", "label": "Peephole Optimization", "status": "passed", "durationMs": peep_ms, "summary": f"{len(peep_raw['transformations'])} rule(s) applied"})

    # Phase 6: Dead-Code Elimination
    t0 = time.perf_counter()
    dce_raw = run_dead_code_elimination(peep_raw["optimizedInstructions"], decl_vars)
    dce_ms = _ms(t0)
    stages.append({"id": "dead_code", "label": "Dead-Code Elimination", "status": "passed", "durationMs": dce_ms, "summary": f"{dce_raw['eliminatedCount']} removed"})

    # Phase 7: Target Code Generation
    t0 = time.perf_counter()
    target_raw = generate_target_code(dce_raw["liveInstructions"])
    target_ms = _ms(t0)
    stages.append({"id": "target", "label": "Target Code Generation", "status": "passed", "durationMs": target_ms, "summary": f"{len(target_raw['instructions'])} asm instruction(s)"})

    orig_count = len(tac_insts)
    peep_count = peep_raw["instructionsAfter"]
    opt_count = dce_raw["instructionsAfter"]
    removed = max(0, orig_count - opt_count)
    reduction_pct = round(((orig_count - opt_count) / orig_count) * 100.0, 2) if orig_count > 0 else 0.0

    techniques = list(peep_raw["rulesSummary"].keys())
    if any(d.category == "unreachable" for d in dce_raw["deadInstructions"]):
        techniques.append("Unreachable Code Elimination")
    if any(d.category == "dead_assignment" for d in dce_raw["deadInstructions"]):
        techniques.append("Liveness Dead-Store Elimination")
    if dce_raw["unusedVariables"]:
        techniques.append("Unused Variable Pruning")

    return {
        "success": True,
        "failedPhase": None,
        "executionTimeMs": _ms(total_start),
        "tokens": [t.to_dict() for t in tokens],
        "ast": ast.to_dict(),
        "intermediate_code": [i.to_dict() for i in tac_insts],
        "peephole_optimized_code": [i.to_dict() for i in peep_raw["optimizedInstructions"]],
        "peephole_report": {
            "originalInstructions": [i.to_dict() for i in peep_raw["originalInstructions"]],
            "optimizedInstructions": [i.to_dict() for i in peep_raw["optimizedInstructions"]],
            "transformations": [t.to_dict() for t in peep_raw["transformations"]],
            "instructionsBefore": peep_raw["instructionsBefore"],
            "instructionsAfter": peep_raw["instructionsAfter"],
            "rulesSummary": peep_raw["rulesSummary"],
        },
        "dead_code_eliminated_code": [i.to_dict() for i in dce_raw["liveInstructions"]],
        "dead_code_report": {
            "originalInstructions": [i.to_dict() for i in dce_raw["originalInstructions"]],
            "liveInstructions": [i.to_dict() for i in dce_raw["liveInstructions"]],
            "deadInstructions": [d.to_dict() for d in dce_raw["deadInstructions"]],
            "unusedVariables": dce_raw["unusedVariables"],
            "eliminatedCount": dce_raw["eliminatedCount"],
            "instructionsBefore": dce_raw["instructionsBefore"],
            "instructionsAfter": dce_raw["instructionsAfter"],
            "optimizedSourcePreview": dce_raw["optimizedSourcePreview"],
        },
        "target_code": [i.to_dict() for i in target_raw["instructions"]],
        "target_report": {
            "architectureName": target_raw["architectureName"],
            "architectureNote": target_raw["architectureNote"],
            "isExecutableMachineCode": target_raw["isExecutableMachineCode"],
            "registersUsed": target_raw["registersUsed"],
            "instructions": [i.to_dict() for i in target_raw["instructions"]],
            "assemblyText": target_raw["assemblyText"],
        },
        "optimization": {
            "original_instructions": orig_count,
            "peephole_instructions": peep_count,
            "optimized_instructions": opt_count,
            "instructions_removed": removed,
            "peephole_removed": max(0, orig_count - peep_count),
            "dead_code_removed": max(0, peep_count - opt_count),
            "reduction_percentage": reduction_pct,
            "techniques_applied": techniques,
            "filter_scores": _compute_filter_scores(
                orig_count,
                max(0, orig_count - peep_count),
                len(peep_raw["transformations"]),
                max(0, peep_count - opt_count),
                len(dce_raw["unusedVariables"]),
                len(target_raw["registersUsed"]),
                reduction_pct,
            ),
        },
        "stages": stages,
        "errors": [],
    }
