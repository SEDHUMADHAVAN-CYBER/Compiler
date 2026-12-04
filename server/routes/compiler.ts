import express from 'express';
import { tokenize } from '../compiler/lexer.ts';
import { parse } from '../compiler/parser.ts';
import { analyzeSemantics } from '../compiler/semantic.ts';
import { compileSource, MAX_SOURCE_LENGTH } from '../compiler/pipeline.ts';
import { EXAMPLE_PROGRAMS } from '../compiler/examples.ts';
import {
  checkDatabaseHealth,
  clearAllHistory,
  deleteHistoryEntry,
  getDashboardStats,
  recordCompilation,
} from '../storage.ts';

export const compilerRouter = express.Router();

const COMPILATION_TIMEOUT_MS = 5000;

compilerRouter.use((_req, res, next) => {
  res.setTimeout(COMPILATION_TIMEOUT_MS, () => {
    if (!res.headersSent) {
      res.status(408).json({
        success: false,
        failedPhase: 'system',
        errors: [
          {
            type: 'SystemError',
            phase: 'system',
            description: `Compilation request timed out after ${COMPILATION_TIMEOUT_MS}ms.`,
            line: 1,
            column: 1,
            suggestion: 'Simplify deeply nested expressions or reduce source size.',
          },
        ],
      });
    }
  });
  next();
});

function validateSourcePayload(
  body: unknown,
): { ok: true; sourceCode: string; title?: string; saveHistory: boolean } | { ok: false; status: number; message: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, message: 'Request body must be a JSON object with a "source_code" field.' };
  }

  const record = body as Record<string, unknown>;
  const sourceCode = record.source_code;

  if (typeof sourceCode !== 'string') {
    return { ok: false, status: 400, message: 'Field "source_code" is required and must be a string.' };
  }

  if (sourceCode.length > MAX_SOURCE_LENGTH) {
    return {
      ok: false,
      status: 413,
      message: `Source code exceeds maximum allowed length of ${MAX_SOURCE_LENGTH} characters.`,
    };
  }

  const title = typeof record.title === 'string' ? record.title : undefined;
  const saveHistory = record.save_history !== false;

  return { ok: true, sourceCode, title, saveHistory };
}

// GET /api/compiler/health
compilerRouter.get('/health', (_req, res) => {
  const dbHealthy = checkDatabaseHealth();
  res.json({
    status: 'ok',
    service: 'EmbedCC Mini Compiler API',
    targetArchitecture: 'EduMCU-16 Educational Pseudo-Assembly',
    database: dbHealthy ? 'connected' : 'unavailable',
    timestamp: new Date().toISOString(),
  });
});

// GET /api/compiler/examples
compilerRouter.get('/examples', (_req, res) => {
  res.json({
    count: EXAMPLE_PROGRAMS.length,
    examples: EXAMPLE_PROGRAMS,
  });
});

// POST /api/compiler/compile
compilerRouter.post('/compile', (req, res) => {
  const validation = validateSourcePayload(req.body);
  if (!validation.ok) {
    res.status(validation.status).json({
      success: false,
      errors: [
        {
          type: 'SystemError',
          phase: 'system',
          description: validation.message,
          line: 1,
          column: 1,
          suggestion: 'Send a valid JSON payload: { "source_code": "int a; a = 10; return a;" }.',
        },
      ],
    });
    return;
  }

  try {
    const result = compileSource(validation.sourceCode);
    if (validation.saveHistory) {
      const historyId = recordCompilation(validation.sourceCode, result, validation.title);
      result.historyId = historyId;
    }
    res.status(200).json(result);
  } catch (err) {
    console.error('Compilation pipeline error:', err);
    res.status(500).json({
      success: false,
      failedPhase: 'system',
      errors: [
        {
          type: 'SystemError',
          phase: 'system',
          description: 'Internal compiler error while executing compilation pipeline.',
          line: 1,
          column: 1,
          suggestion: 'Verify your source syntax and try compiling again.',
        },
      ],
    });
  }
});

// POST /api/compiler/lexical-analysis
compilerRouter.post('/lexical-analysis', (req, res) => {
  const validation = validateSourcePayload(req.body);
  if (!validation.ok) {
    res.status(validation.status).json({ success: false, message: validation.message });
    return;
  }

  const lexResult = tokenize(validation.sourceCode);
  res.status(200).json({
    success: lexResult.errors.length === 0,
    tokens: lexResult.tokens,
    errors: lexResult.errors,
  });
});

// POST /api/compiler/syntax-analysis
compilerRouter.post('/syntax-analysis', (req, res) => {
  const validation = validateSourcePayload(req.body);
  if (!validation.ok) {
    res.status(validation.status).json({ success: false, message: validation.message });
    return;
  }

  const lexResult = tokenize(validation.sourceCode);
  if (lexResult.errors.length > 0) {
    res.status(200).json({
      success: false,
      failedPhase: 'lexical',
      tokens: lexResult.tokens,
      ast: null,
      errors: lexResult.errors,
    });
    return;
  }

  const parseResult = parse(lexResult.tokens);
  if (parseResult.errors.length > 0 || !parseResult.ast) {
    res.status(200).json({
      success: false,
      failedPhase: 'syntax',
      tokens: lexResult.tokens,
      ast: null,
      errors: parseResult.errors,
    });
    return;
  }

  const semanticErrors = analyzeSemantics(parseResult.ast);
  res.status(200).json({
    success: semanticErrors.length === 0,
    failedPhase: semanticErrors.length > 0 ? 'semantic' : null,
    tokens: lexResult.tokens,
    ast: parseResult.ast,
    errors: semanticErrors,
  });
});

// POST /api/compiler/optimize
compilerRouter.post('/optimize', (req, res) => {
  const validation = validateSourcePayload(req.body);
  if (!validation.ok) {
    res.status(validation.status).json({ success: false, message: validation.message });
    return;
  }

  const result = compileSource(validation.sourceCode);
  res.status(200).json({
    success: result.success,
    failedPhase: result.failedPhase,
    intermediate_code: result.intermediate_code,
    peephole_optimized_code: result.peephole_optimized_code,
    peephole_report: result.peephole_report,
    dead_code_eliminated_code: result.dead_code_eliminated_code,
    dead_code_report: result.dead_code_report,
    optimization: result.optimization,
    errors: result.errors,
  });
});

// GET /api/compiler/history
compilerRouter.get('/history', (req, res) => {
  const limitParam = Number(req.query.limit ?? 30);
  const stats = getDashboardStats(Number.isFinite(limitParam) ? limitParam : 30);
  res.json(stats);
});

// DELETE /api/compiler/history/:id
compilerRouter.delete('/history/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: 'Invalid history entry ID.' });
    return;
  }
  const deleted = deleteHistoryEntry(id);
  res.json({ success: deleted, deletedId: id });
});

// DELETE /api/compiler/history
compilerRouter.delete('/history', (_req, res) => {
  const count = clearAllHistory();
  res.json({ success: true, clearedCount: count });
});
