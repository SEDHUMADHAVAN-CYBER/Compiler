export type TokenType =
  | 'KEYWORD'
  | 'IDENTIFIER'
  | 'OPERATOR'
  | 'SYMBOL'
  | 'INTEGER_CONSTANT'
  | 'FLOAT_CONSTANT'
  | 'CHAR_CONSTANT';

export interface Token {
  number: number;
  value: string;
  type: TokenType;
  line: number;
  column: number;
}

export type CompilerErrorType = 'LexicalError' | 'SyntaxError' | 'SemanticError' | 'SystemError';

export interface CompilerError {
  type: CompilerErrorType;
  phase: 'lexical' | 'syntax' | 'semantic' | 'system';
  description: string;
  line: number;
  column: number;
  suggestion: string;
}

export interface ASTNode {
  type: string;
  name?: string;
  dataType?: string;
  isConst?: boolean;
  operator?: string;
  value?: string | number;
  literalType?: 'int' | 'float' | 'char';
  prefix?: boolean;
  line?: number;
  column?: number;
  body?: ASTNode[];
  declarations?: ASTNode[];
  params?: Array<{ name: string; dataType: string; line: number; column: number }>;
  init?: ASTNode | null;
  test?: ASTNode | null;
  condition?: ASTNode | null;
  update?: ASTNode | null;
  consequent?: ASTNode | null;
  alternate?: ASTNode | null;
  left?: ASTNode;
  right?: ASTNode;
  operand?: ASTNode;
  target?: ASTNode;
  argument?: ASTNode | null;
  expression?: ASTNode;
  callee?: string;
  arguments?: ASTNode[];
  index?: ASTNode;
  arraySize?: number;
}

export type TACOp =
  | 'DECL'
  | 'ASSIGN'
  | 'ADD'
  | 'SUB'
  | 'MUL'
  | 'DIV'
  | 'MOD'
  | 'EQ'
  | 'NEQ'
  | 'LT'
  | 'GT'
  | 'LTE'
  | 'GTE'
  | 'AND'
  | 'OR'
  | 'NEG'
  | 'NOT'
  | 'LABEL'
  | 'GOTO'
  | 'IF_FALSE'
  | 'IF_TRUE'
  | 'RETURN'
  | 'PARAM'
  | 'CALL'
  | 'FUNC_BEGIN'
  | 'FUNC_END'
  | 'ARRAY_LOAD'
  | 'ARRAY_STORE';

export interface TACInstruction {
  id: number;
  op: TACOp;
  result?: string;
  arg1?: string;
  arg2?: string;
  label?: string;
  dataType?: string;
  text: string;
  sourceLine?: number;
  hasSideEffect?: boolean;
}

export interface PeepholeTransformation {
  ruleId: string;
  ruleName: string;
  lineIndex: number;
  originalInstructions: string[];
  optimizedInstruction: string | null;
  reason: string;
}

export interface PeepholeReport {
  originalInstructions: TACInstruction[];
  optimizedInstructions: TACInstruction[];
  transformations: PeepholeTransformation[];
  instructionsBefore: number;
  instructionsAfter: number;
  rulesSummary: Record<string, number>;
}

export interface DeadCodeItem {
  instructionId: number;
  text: string;
  sourceLine?: number;
  reason: string;
  category: 'unreachable' | 'dead_assignment' | 'unused_declaration';
}

export interface DeadCodeReport {
  originalInstructions: TACInstruction[];
  liveInstructions: TACInstruction[];
  deadInstructions: DeadCodeItem[];
  unusedVariables: string[];
  eliminatedCount: number;
  instructionsBefore: number;
  instructionsAfter: number;
  optimizedSourcePreview: string;
}

export interface TargetInstruction {
  lineNumber: number;
  label?: string;
  opcode: string;
  operands: string[];
  comment?: string;
  text: string;
}

export interface TargetCodeReport {
  architectureName: string;
  architectureNote: string;
  isExecutableMachineCode: boolean;
  registersUsed: string[];
  registerAssignments?: Array<{ register: string; symbol: string }>;
  instructions: TargetInstruction[];
  assemblyText: string;
}

export interface FilterScoreBreakdown {
  overall_score: number;
  peephole_filter_score: number;
  dead_code_filter_score: number;
  register_efficiency_score: number;
  code_compactness_score: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'Baseline';
}

export interface OptimizationMetrics {
  original_instructions: number;
  peephole_instructions: number;
  optimized_instructions: number;
  instructions_removed: number;
  peephole_removed: number;
  dead_code_removed: number;
  reduction_percentage: number;
  techniques_applied: string[];
  filter_scores: FilterScoreBreakdown;
}

export interface PipelineStageResult {
  id:
    | 'lexical'
    | 'syntax'
    | 'semantic'
    | 'intermediate'
    | 'peephole'
    | 'dead_code'
    | 'target';
  label: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  summary: string;
}

export interface CompilationResult {
  success: boolean;
  failedPhase?: 'lexical' | 'syntax' | 'semantic' | 'system' | null;
  executionTimeMs: number;
  tokens: Token[];
  ast: ASTNode | null;
  intermediate_code: TACInstruction[];
  peephole_optimized_code: TACInstruction[];
  peephole_report: PeepholeReport | null;
  dead_code_eliminated_code: TACInstruction[];
  dead_code_report: DeadCodeReport | null;
  target_code: TargetInstruction[];
  target_report: TargetCodeReport | null;
  optimization: OptimizationMetrics;
  stages: PipelineStageResult[];
  errors: CompilerError[];
  historyId?: number;
}

export interface ExampleProgram {
  id: string;
  title: string;
  filename: string;
  category: 'Arithmetic' | 'Optimization' | 'Dead Code' | 'Control Flow' | 'Embedded Systems';
  description: string;
  expectedHighlights: string[];
  code: string;
}

export interface CompilationHistoryEntry {
  id: number;
  title: string;
  sourceCode: string;
  status: 'success' | 'failed';
  failedPhase: string | null;
  originalInstructions: number;
  optimizedInstructions: number;
  instructionsRemoved: number;
  reductionPercentage: number;
  errorCount: number;
  createdAt: string;
}

export interface DashboardStats {
  totalCompilations: number;
  successfulCompilations: number;
  failedCompilations: number;
  averageOptimizationPercentage: number;
  totalInstructionsEliminated: number;
  recentHistory: CompilationHistoryEntry[];
}
