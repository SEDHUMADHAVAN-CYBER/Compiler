"""Pydantic request and response schemas for the FastAPI compiler endpoints."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from ..utils.limits import MAX_SOURCE_LENGTH


class CompileRequest(BaseModel):
    source_code: str = Field(..., max_length=MAX_SOURCE_LENGTH, description="Embedded C-subset source program")
    title: Optional[str] = Field(default=None, max_length=120, description="Optional filename or program title")
    save_history: bool = Field(default=True, description="Whether to persist this compilation run in SQLite")


class FilterScoreBreakdownSchema(BaseModel):
    overall_score: int = 0
    peephole_filter_score: int = 0
    dead_code_filter_score: int = 0
    register_efficiency_score: int = 0
    code_compactness_score: int = 0
    grade: str = "Baseline"


class OptimizationMetricsSchema(BaseModel):
    original_instructions: int = 0
    peephole_instructions: int = 0
    optimized_instructions: int = 0
    instructions_removed: int = 0
    peephole_removed: int = 0
    dead_code_removed: int = 0
    reduction_percentage: float = 0.0
    techniques_applied: List[str] = Field(default_factory=list)
    filter_scores: FilterScoreBreakdownSchema = Field(default_factory=FilterScoreBreakdownSchema)


class CompileResponse(BaseModel):
    success: bool
    failedPhase: Optional[str] = None
    executionTimeMs: float = 0.0
    tokens: List[Dict[str, Any]] = Field(default_factory=list)
    ast: Optional[Dict[str, Any]] = None
    intermediate_code: List[Dict[str, Any]] = Field(default_factory=list)
    peephole_optimized_code: List[Dict[str, Any]] = Field(default_factory=list)
    peephole_report: Optional[Dict[str, Any]] = None
    dead_code_eliminated_code: List[Dict[str, Any]] = Field(default_factory=list)
    dead_code_report: Optional[Dict[str, Any]] = None
    target_code: List[Dict[str, Any]] = Field(default_factory=list)
    target_report: Optional[Dict[str, Any]] = None
    optimization: OptimizationMetricsSchema = Field(default_factory=OptimizationMetricsSchema)
    stages: List[Dict[str, Any]] = Field(default_factory=list)
    errors: List[Dict[str, Any]] = Field(default_factory=list)
    historyId: Optional[int] = None
