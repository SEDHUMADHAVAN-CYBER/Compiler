import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  CompilationHistoryEntry,
  CompilationResult,
  DashboardStats,
} from '../shared/compilerTypes.ts';

interface HistoryRow {
  id: number;
  title: string;
  source_code: string;
  status: 'success' | 'failed';
  failed_phase: string | null;
  original_instructions: number;
  optimized_instructions: number;
  instructions_removed: number;
  reduction_percentage: number;
  error_count: number;
  created_at: string;
}

interface AggregateRow {
  total: number;
  succeeded: number;
  failed: number;
  avg_reduction: number | null;
  total_removed: number | null;
}

let db: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (db) return db;

  const configuredPath =
    process.env.COMPILER_DB_PATH || path.resolve(process.cwd(), 'data', 'compiler_history.sqlite');
  const dir = path.dirname(configuredPath);

  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    db = new DatabaseSync(configuredPath);
  } catch {
    // Fallback to in-memory SQLite if filesystem is read-only
    db = new DatabaseSync(':memory:');
  }

  db.exec(`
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
    );
  `);

  return db;
}

function mapRow(row: HistoryRow): CompilationHistoryEntry {
  return {
    id: Number(row.id),
    title: String(row.title),
    sourceCode: String(row.source_code),
    status: row.status === 'success' ? 'success' : 'failed',
    failedPhase: row.failed_phase ? String(row.failed_phase) : null,
    originalInstructions: Number(row.original_instructions),
    optimizedInstructions: Number(row.optimized_instructions),
    instructionsRemoved: Number(row.instructions_removed),
    reductionPercentage: Number(row.reduction_percentage),
    errorCount: Number(row.error_count),
    createdAt: String(row.created_at),
  };
}

export function recordCompilation(
  sourceCode: string,
  result: CompilationResult,
  title?: string,
): number {
  const database = getDb();
  const safeTitle = (title?.trim() || 'untitled.c').slice(0, 120);
  const stmt = database.prepare(`
    INSERT INTO compilation_history (
      title,
      source_code,
      status,
      failed_phase,
      original_instructions,
      optimized_instructions,
      instructions_removed,
      reduction_percentage,
      error_count,
      created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    safeTitle,
    sourceCode,
    result.success ? 'success' : 'failed',
    result.failedPhase ?? null,
    result.optimization.original_instructions,
    result.optimization.optimized_instructions,
    result.optimization.instructions_removed,
    result.optimization.reduction_percentage,
    result.errors.length,
    new Date().toISOString(),
  );

  return Number(info.lastInsertRowid);
}

export function getDashboardStats(limit = 25): DashboardStats {
  const database = getDb();
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));

  const aggStmt = database.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS succeeded,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
      AVG(CASE WHEN status = 'success' THEN reduction_percentage ELSE NULL END) AS avg_reduction,
      SUM(CASE WHEN status = 'success' THEN instructions_removed ELSE 0 END) AS total_removed
    FROM compilation_history
  `);
  const agg = aggStmt.get() as unknown as AggregateRow | undefined;

  const listStmt = database.prepare(`
    SELECT *
    FROM compilation_history
    ORDER BY id DESC
    LIMIT ?
  `);
  const rows = listStmt.all(safeLimit) as unknown as HistoryRow[];

  return {
    totalCompilations: Number(agg?.total ?? 0),
    successfulCompilations: Number(agg?.succeeded ?? 0),
    failedCompilations: Number(agg?.failed ?? 0),
    averageOptimizationPercentage:
      agg?.avg_reduction !== null && agg?.avg_reduction !== undefined
        ? Math.round(Number(agg.avg_reduction) * 100) / 100
        : 0,
    totalInstructionsEliminated: Number(agg?.total_removed ?? 0),
    recentHistory: rows.map(mapRow),
  };
}

export function deleteHistoryEntry(id: number): boolean {
  const database = getDb();
  const stmt = database.prepare('DELETE FROM compilation_history WHERE id = ?');
  const info = stmt.run(id);
  return Number(info.changes) > 0;
}

export function clearAllHistory(): number {
  const database = getDb();
  const stmt = database.prepare('DELETE FROM compilation_history');
  const info = stmt.run();
  return Number(info.changes);
}

export function checkDatabaseHealth(): boolean {
  try {
    const database = getDb();
    database.prepare('SELECT 1').get();
    return true;
  } catch {
    return false;
  }
}
