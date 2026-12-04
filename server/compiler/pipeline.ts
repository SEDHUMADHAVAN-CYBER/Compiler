import { performance } from 'node:perf_hooks';
import type {
  CompilationResult,
  OptimizationMetrics,
  PipelineStageResult,
} from '../../shared/compilerTypes.ts';
import { tokenize } from './lexer.ts';
import { parse } from './parser.ts';
import { analyzeSemantics } from './semantic.ts';
import { generateIntermediateCode } from './intermediate.ts';
import { runPeepholeOptimization } from './peephole.ts';
import { runDeadCodeElimination } from './deadCode.ts';
import { generateTargetCode } from './targetGenerator.ts';

export const MAX_SOURCE_LENGTH = 50_000;

function roundMs(val: number): number {
  return Math.round(val * 100) / 100;
}

function emptyOptimization(): OptimizationMetrics {
  return {
    original_instructions: 0,
    peephole_instructions: 0,
    optimized_instructions: 0,
    instructions_removed: 0,
    peephole_removed: 0,
    dead_code_removed: 0,
    reduction_percentage: 0,
    techniques_applied: [],
    filter_scores: {
      overall_score: 0,
      peephole_filter_score: 0,
      dead_code_filter_score: 0,
      register_efficiency_score: 0,
      code_compactness_score: 0,
      grade: 'Baseline',
    },
  };
}

/**
 * Executes the complete sequential Embedded C compilation pipeline:
 * Source -> Lexer -> Parser/AST -> Semantic Analysis -> Three-Address Code
 *        -> Peephole Optimization -> Dead-Code Elimination -> Target Code Generation.
 *
 * Strictly fail-fast: if Lexical, Syntax, or Semantic analysis fails,
 * downstream stages are skipped so misleading output is never generated.
 */
export function compileSource(sourceCode: string): CompilationResult {
  const totalStart = performance.now();
  const stages: PipelineStageResult[] = [];

  if (typeof sourceCode !== 'string') {
    return {
      success: false,
      failedPhase: 'system',
      executionTimeMs: 0,
      tokens: [],
      ast: null,
      intermediate_code: [],
      peephole_optimized_code: [],
      peephole_report: null,
      dead_code_eliminated_code: [],
      dead_code_report: null,
      target_code: [],
      target_report: null,
      optimization: emptyOptimization(),
      stages: [],
      errors: [
        {
          type: 'SystemError',
          phase: 'system',
          description: 'Invalid source_code input: expected a string.',
          line: 1,
          column: 1,
          suggestion: 'Submit valid Embedded C source code text.',
        },
      ],
    };
  }

  if (sourceCode.length > MAX_SOURCE_LENGTH) {
    return {
      success: false,
      failedPhase: 'system',
      executionTimeMs: roundMs(performance.now() - totalStart),
      tokens: [],
      ast: null,
      intermediate_code: [],
      peephole_optimized_code: [],
      peephole_report: null,
      dead_code_eliminated_code: [],
      dead_code_report: null,
      target_code: [],
      target_report: null,
      optimization: emptyOptimization(),
      stages: [],
      errors: [
        {
          type: 'SystemError',
          phase: 'system',
          description: `Source code exceeds the maximum allowed size of ${MAX_SOURCE_LENGTH.toLocaleString()} characters.`,
          line: 1,
          column: 1,
          suggestion: 'Reduce program size before compiling.',
        },
      ],
    };
  }

  // Stage 1: Lexical Analysis
  const lexStart = performance.now();
  const lexResult = tokenize(sourceCode);
  const lexDur = roundMs(performance.now() - lexStart);

  if (lexResult.errors.length > 0) {
    stages.push(
      {
        id: 'lexical',
        label: 'Lexical Analysis',
        status: 'failed',
        durationMs: lexDur,
        summary: `${lexResult.errors.length} lexical error(s) detected`,
      },
      { id: 'syntax', label: 'Syntax Analysis & AST', status: 'skipped', durationMs: 0, summary: 'Skipped due to lexical errors' },
      { id: 'semantic', label: 'Semantic Validation', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'intermediate', label: 'Three-Address Code', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'peephole', label: 'Peephole Optimization', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'dead_code', label: 'Dead-Code Elimination', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'target', label: 'Target Code Generation', status: 'skipped', durationMs: 0, summary: 'Skipped' },
    );

    return {
      success: false,
      failedPhase: 'lexical',
      executionTimeMs: roundMs(performance.now() - totalStart),
      tokens: lexResult.tokens,
      ast: null,
      intermediate_code: [],
      peephole_optimized_code: [],
      peephole_report: null,
      dead_code_eliminated_code: [],
      dead_code_report: null,
      target_code: [],
      target_report: null,
      optimization: emptyOptimization(),
      stages,
      errors: lexResult.errors,
    };
  }

  stages.push({
    id: 'lexical',
    label: 'Lexical Analysis',
    status: 'passed',
    durationMs: lexDur,
    summary: `${lexResult.tokens.length} token(s) recognized`,
  });

  // Stage 2: Syntax Analysis & AST Construction
  const parseStart = performance.now();
  const parseResult = parse(lexResult.tokens);
  const parseDur = roundMs(performance.now() - parseStart);

  if (parseResult.errors.length > 0 || !parseResult.ast) {
    stages.push(
      {
        id: 'syntax',
        label: 'Syntax Analysis & AST',
        status: 'failed',
        durationMs: parseDur,
        summary: `${parseResult.errors.length} syntax error(s) detected`,
      },
      { id: 'semantic', label: 'Semantic Validation', status: 'skipped', durationMs: 0, summary: 'Skipped due to syntax errors' },
      { id: 'intermediate', label: 'Three-Address Code', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'peephole', label: 'Peephole Optimization', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'dead_code', label: 'Dead-Code Elimination', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'target', label: 'Target Code Generation', status: 'skipped', durationMs: 0, summary: 'Skipped' },
    );

    return {
      success: false,
      failedPhase: 'syntax',
      executionTimeMs: roundMs(performance.now() - totalStart),
      tokens: lexResult.tokens,
      ast: null,
      intermediate_code: [],
      peephole_optimized_code: [],
      peephole_report: null,
      dead_code_eliminated_code: [],
      dead_code_report: null,
      target_code: [],
      target_report: null,
      optimization: emptyOptimization(),
      stages,
      errors: parseResult.errors,
    };
  }

  stages.push({
    id: 'syntax',
    label: 'Syntax Analysis & AST',
    status: 'passed',
    durationMs: parseDur,
    summary: `AST built (${parseResult.ast.body?.length ?? 0} top-level node(s))`,
  });

  // Stage 3: Semantic Analysis
  const semStart = performance.now();
  const semanticErrors = analyzeSemantics(parseResult.ast);
  const semDur = roundMs(performance.now() - semStart);

  if (semanticErrors.length > 0) {
    stages.push(
      {
        id: 'semantic',
        label: 'Semantic Validation',
        status: 'failed',
        durationMs: semDur,
        summary: `${semanticErrors.length} semantic error(s) detected`,
      },
      { id: 'intermediate', label: 'Three-Address Code', status: 'skipped', durationMs: 0, summary: 'Skipped due to semantic errors' },
      { id: 'peephole', label: 'Peephole Optimization', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'dead_code', label: 'Dead-Code Elimination', status: 'skipped', durationMs: 0, summary: 'Skipped' },
      { id: 'target', label: 'Target Code Generation', status: 'skipped', durationMs: 0, summary: 'Skipped' },
    );

    return {
      success: false,
      failedPhase: 'semantic',
      executionTimeMs: roundMs(performance.now() - totalStart),
      tokens: lexResult.tokens,
      ast: parseResult.ast,
      intermediate_code: [],
      peephole_optimized_code: [],
      peephole_report: null,
      dead_code_eliminated_code: [],
      dead_code_report: null,
      target_code: [],
      target_report: null,
      optimization: emptyOptimization(),
      stages,
      errors: semanticErrors,
    };
  }

  stages.push({
    id: 'semantic',
    label: 'Semantic Validation',
    status: 'passed',
    durationMs: semDur,
    summary: 'Symbol table & type checks passed',
  });

  // Stage 4: Intermediate Code Generation (TAC)
  const tacStart = performance.now();
  const tacResult = generateIntermediateCode(parseResult.ast);
  const tacDur = roundMs(performance.now() - tacStart);

  stages.push({
    id: 'intermediate',
    label: 'Three-Address Code',
    status: 'passed',
    durationMs: tacDur,
    summary: `${tacResult.instructions.length} TAC instruction(s) emitted`,
  });

  // Stage 5: Peephole Optimization
  const peepStart = performance.now();
  const peepholeReport = runPeepholeOptimization(tacResult.instructions);
  const peepDur = roundMs(performance.now() - peepStart);

  stages.push({
    id: 'peephole',
    label: 'Peephole Optimization',
    status: 'passed',
    durationMs: peepDur,
    summary: `${peepholeReport.transformations.length} rule application(s), ${peepholeReport.instructionsAfter} instruction(s)`,
  });

  // Stage 6: Dead-Code Elimination
  const dceStart = performance.now();
  const deadCodeReport = runDeadCodeElimination(
    peepholeReport.optimizedInstructions,
    tacResult.declaredVariables,
  );
  const dceDur = roundMs(performance.now() - dceStart);

  stages.push({
    id: 'dead_code',
    label: 'Dead-Code Elimination',
    status: 'passed',
    durationMs: dceDur,
    summary: `${deadCodeReport.eliminatedCount} instruction(s) & ${deadCodeReport.unusedVariables.length} unused var(s) removed`,
  });

  // Stage 7: Target Code Generation (EduMCU-16 Pseudo-Assembly)
  const targetStart = performance.now();
  const targetReport = generateTargetCode(deadCodeReport.liveInstructions);
  const targetDur = roundMs(performance.now() - targetStart);

  stages.push({
    id: 'target',
    label: 'Target Code Generation',
    status: 'passed',
    durationMs: targetDur,
    summary: `${targetReport.instructions.length} pseudo-assembly instruction(s) emitted`,
  });

  // Optimization Analytics (safely handle zero instructions)
  const originalCount = tacResult.instructions.length;
  const peepholeCount = peepholeReport.instructionsAfter;
  const optimizedCount = deadCodeReport.instructionsAfter;
  const instructionsRemoved = Math.max(0, originalCount - optimizedCount);
  const peepholeRemoved = Math.max(0, originalCount - peepholeCount);
  const deadCodeRemoved = Math.max(0, peepholeCount - optimizedCount);
  const reductionPercentage =
    originalCount > 0
      ? Math.round(((originalCount - optimizedCount) / originalCount) * 10000) / 100
      : 0;

  const techniquesSet = new Set<string>(Object.keys(peepholeReport.rulesSummary));
  if (deadCodeReport.deadInstructions.some((d) => d.category === 'unreachable')) {
    techniquesSet.add('Unreachable Code Elimination');
  }
  if (deadCodeReport.deadInstructions.some((d) => d.category === 'dead_assignment')) {
    techniquesSet.add('Liveness Dead-Store Elimination');
  }
  if (deadCodeReport.unusedVariables.length > 0) {
    techniquesSet.add('Unused Variable Pruning');
  }

  const peepTransformCount = peepholeReport.transformations.length;
  const unusedVarCount = deadCodeReport.unusedVariables.length;
  const regsUsedCount = targetReport.registersUsed.length;

  let filterScores: OptimizationMetrics['filter_scores'];
  if (originalCount === 0) {
    filterScores = {
      overall_score: 0,
      peephole_filter_score: 0,
      dead_code_filter_score: 0,
      register_efficiency_score: 0,
      code_compactness_score: 0,
      grade: 'Baseline',
    };
  } else {
    const peepholeFilterScore = Math.min(
      100,
      Math.round(((peepholeRemoved * 1.2 + peepTransformCount * 0.6) / originalCount) * 100),
    );
    const deadCodeFilterScore = Math.min(
      100,
      Math.round(((deadCodeRemoved + unusedVarCount * 0.5) / originalCount) * 100),
    );
    const registerEfficiencyScore = Math.max(
      0,
      Math.min(100, Math.round((1 - Math.max(0, regsUsedCount - 1) / 8) * 100)),
    );
    const codeCompactnessScore = Math.min(100, Math.round(50 + reductionPercentage * 0.5));
    const overallScore = Math.min(
      100,
      Math.round(
        40 +
          reductionPercentage * 0.4 +
          Math.min(100, peepTransformCount * 12) * 0.1 +
          registerEfficiencyScore * 0.1,
      ),
    );
    const grade: OptimizationMetrics['filter_scores']['grade'] =
      overallScore >= 85
        ? 'A+'
        : overallScore >= 75
        ? 'A'
        : overallScore >= 65
        ? 'B'
        : overallScore >= 50
        ? 'C'
        : 'Baseline';

    filterScores = {
      overall_score: overallScore,
      peephole_filter_score: peepholeFilterScore,
      dead_code_filter_score: deadCodeFilterScore,
      register_efficiency_score: registerEfficiencyScore,
      code_compactness_score: codeCompactnessScore,
      grade,
    };
  }

  const optimization: OptimizationMetrics = {
    original_instructions: originalCount,
    peephole_instructions: peepholeCount,
    optimized_instructions: optimizedCount,
    instructions_removed: instructionsRemoved,
    peephole_removed: peepholeRemoved,
    dead_code_removed: deadCodeRemoved,
    reduction_percentage: reductionPercentage,
    techniques_applied: [...techniquesSet],
    filter_scores: filterScores,
  };

  return {
    success: true,
    failedPhase: null,
    executionTimeMs: roundMs(performance.now() - totalStart),
    tokens: lexResult.tokens,
    ast: parseResult.ast,
    intermediate_code: tacResult.instructions,
    peephole_optimized_code: peepholeReport.optimizedInstructions,
    peephole_report: peepholeReport,
    dead_code_eliminated_code: deadCodeReport.liveInstructions,
    dead_code_report: deadCodeReport,
    target_code: targetReport.instructions,
    target_report: targetReport,
    optimization,
    stages,
    errors: [],
  };
}
