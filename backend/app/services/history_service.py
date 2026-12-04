"""SQLite persistence service for compilation history using parameterized queries."""

from __future__ import annotations

import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

DB_PATH = os.environ.get("COMPILER_DB_PATH", str(Path(__file__).resolve().parents[2] / "data" / "compiler_history.sqlite"))


def _connect() -> sqlite3.Connection:
    db_file = Path(DB_PATH)
    db_file.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_file))
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS compilation_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            source_code TEXT NOT NULL,
            status TEXT NOT NULL,
            failed_phase TEXT,
            original_instructions INTEGER NOT NULL DEFAULT 0,
            optimized_instructions INTEGER NOT NULL DEFAULT 0,
            instructions_removed INTEGER NOT NULL DEFAULT 0,
            reduction_percentage REAL NOT NULL DEFAULT 0,
            error_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """
    )
    return conn


def record_compilation(source_code: str, result: Dict[str, Any], title: Optional[str] = None) -> int:
    safe_title = (title.strip() if title and title.strip() else "untitled.c")[:120]
    opt = result.get("optimization", {})
    with _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO compilation_history (
                title, source_code, status, failed_phase,
                original_instructions, optimized_instructions,
                instructions_removed, reduction_percentage,
                error_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                safe_title,
                source_code,
                "success" if result.get("success") else "failed",
                result.get("failedPhase"),
                int(opt.get("original_instructions", 0)),
                int(opt.get("optimized_instructions", 0)),
                int(opt.get("instructions_removed", 0)),
                float(opt.get("reduction_percentage", 0.0)),
                len(result.get("errors", [])),
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        return int(cur.lastrowid or 0)


def get_dashboard_stats(limit: int = 30) -> Dict[str, Any]:
    safe_limit = max(1, min(100, int(limit)))
    with _connect() as conn:
        agg = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS succeeded,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
                AVG(CASE WHEN status = 'success' THEN reduction_percentage ELSE NULL END) AS avg_reduction,
                SUM(CASE WHEN status = 'success' THEN instructions_removed ELSE 0 END) AS total_removed
            FROM compilation_history
            """
        ).fetchone()

        rows = conn.execute(
            "SELECT * FROM compilation_history ORDER BY id DESC LIMIT ?",
            (safe_limit,),
        ).fetchall()

    return {
        "totalCompilations": int(agg["total"] or 0),
        "successfulCompilations": int(agg["succeeded"] or 0),
        "failedCompilations": int(agg["failed"] or 0),
        "averageOptimizationPercentage": round(float(agg["avg_reduction"] or 0.0), 2),
        "totalInstructionsEliminated": int(agg["total_removed"] or 0),
        "recentHistory": [
            {
                "id": int(r["id"]),
                "title": str(r["title"]),
                "sourceCode": str(r["source_code"]),
                "status": "success" if r["status"] == "success" else "failed",
                "failedPhase": r["failed_phase"],
                "originalInstructions": int(r["original_instructions"]),
                "optimizedInstructions": int(r["optimized_instructions"]),
                "instructionsRemoved": int(r["instructions_removed"]),
                "reductionPercentage": float(r["reduction_percentage"]),
                "errorCount": int(r["error_count"]),
                "createdAt": str(r["created_at"]),
            }
            for r in rows
        ],
    }


def delete_history_entry(entry_id: int) -> bool:
    with _connect() as conn:
        cur = conn.execute("DELETE FROM compilation_history WHERE id = ?", (entry_id,))
        return cur.rowcount > 0


def clear_all_history() -> int:
    with _connect() as conn:
        cur = conn.execute("DELETE FROM compilation_history")
        return cur.rowcount


def check_db_health() -> bool:
    try:
        with _connect() as conn:
            conn.execute("SELECT 1").fetchone()
        return True
    except Exception:
        return False
