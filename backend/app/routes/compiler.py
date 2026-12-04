"""FastAPI router exposing all EmbedCC Mini Compiler endpoints."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, HTTPException, Query

from ..compiler.lexer import tokenize
from ..compiler.parser import parse
from ..compiler.semantic import analyze_semantics
from ..models.schemas import CompileRequest
from ..services.compiler_service import compile_source
from ..services.examples import EXAMPLE_PROGRAMS
from ..services.history_service import (
    check_db_health,
    clear_all_history,
    delete_history_entry,
    get_dashboard_stats,
    record_compilation,
)
from ..utils.limits import CompilationTimeoutError, run_with_timeout

router = APIRouter(prefix="/api/compiler", tags=["Compiler"])


@router.get("/health")
def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "EmbedCC Mini Compiler FastAPI Backend",
        "targetArchitecture": "EduMCU-16 Educational Pseudo-Assembly",
        "database": "connected" if check_db_health() else "unavailable",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/examples")
def list_examples() -> Dict[str, Any]:
    return {"count": len(EXAMPLE_PROGRAMS), "examples": EXAMPLE_PROGRAMS}


@router.post("/compile")
def compile_endpoint(payload: CompileRequest) -> Dict[str, Any]:
    try:
        result = run_with_timeout(compile_source, payload.source_code)
    except CompilationTimeoutError as exc:
        raise HTTPException(status_code=408, detail=str(exc)) from exc

    if payload.save_history:
        result["historyId"] = record_compilation(payload.source_code, result, payload.title)
    return result


@router.post("/lexical-analysis")
def lexical_analysis_endpoint(payload: CompileRequest) -> Dict[str, Any]:
    tokens, errors = run_with_timeout(tokenize, payload.source_code)
    return {
        "success": len(errors) == 0,
        "tokens": [t.to_dict() for t in tokens],
        "errors": [e.to_dict() for e in errors],
    }


@router.post("/syntax-analysis")
def syntax_analysis_endpoint(payload: CompileRequest) -> Dict[str, Any]:
    tokens, lex_errors = run_with_timeout(tokenize, payload.source_code)
    if lex_errors:
        return {
            "success": False,
            "failedPhase": "lexical",
            "tokens": [t.to_dict() for t in tokens],
            "ast": None,
            "errors": [e.to_dict() for e in lex_errors],
        }
    ast, parse_errors = run_with_timeout(parse, tokens)
    if parse_errors or ast is None:
        return {
            "success": False,
            "failedPhase": "syntax",
            "tokens": [t.to_dict() for t in tokens],
            "ast": None,
            "errors": [e.to_dict() for e in parse_errors],
        }
    sem_errors = analyze_semantics(ast)
    return {
        "success": len(sem_errors) == 0,
        "failedPhase": "semantic" if sem_errors else None,
        "tokens": [t.to_dict() for t in tokens],
        "ast": ast.to_dict(),
        "errors": [e.to_dict() for e in sem_errors],
    }


@router.post("/optimize")
def optimize_endpoint(payload: CompileRequest) -> Dict[str, Any]:
    try:
        result = run_with_timeout(compile_source, payload.source_code)
    except CompilationTimeoutError as exc:
        raise HTTPException(status_code=408, detail=str(exc)) from exc

    return {
        "success": result["success"],
        "failedPhase": result["failedPhase"],
        "intermediate_code": result["intermediate_code"],
        "peephole_optimized_code": result["peephole_optimized_code"],
        "peephole_report": result["peephole_report"],
        "dead_code_eliminated_code": result["dead_code_eliminated_code"],
        "dead_code_report": result["dead_code_report"],
        "optimization": result["optimization"],
        "errors": result["errors"],
    }


@router.get("/history")
def history_endpoint(limit: int = Query(default=30, ge=1, le=100)) -> Dict[str, Any]:
    return get_dashboard_stats(limit)


@router.delete("/history/{entry_id}")
def delete_history_endpoint(entry_id: int) -> Dict[str, Any]:
    if entry_id <= 0:
        raise HTTPException(status_code=400, detail="Invalid history entry ID.")
    return {"success": delete_history_entry(entry_id), "deletedId": entry_id}


@router.delete("/history")
def clear_history_endpoint() -> Dict[str, Any]:
    return {"success": True, "clearedCount": clear_all_history()}
