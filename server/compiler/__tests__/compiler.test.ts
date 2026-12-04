import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../lexer.ts';
import { parse } from '../parser.ts';
import { analyzeSemantics } from '../semantic.ts';
import { generateIntermediateCode } from '../intermediate.ts';
import { runPeepholeOptimization } from '../peephole.ts';
import { runDeadCodeElimination } from '../deadCode.ts';
import { generateTargetCode } from '../targetGenerator.ts';
import { compileSource } from '../pipeline.ts';
import { EXAMPLE_PROGRAMS } from '../examples.ts';

describe('EmbedCC Mini Compiler Engine', () => {
  it('1. Token recognition for keywords, identifiers, operators, symbols, and constants', () => {
    const src = `const int maxVal = 42;
float ratio = 3.14;
char flag = 'A';
if (maxVal >= 10) { maxVal++; }`;
    const { tokens, errors } = tokenize(src);
    assert.equal(errors.length, 0);

    const keywords = tokens.filter((t) => t.type === 'KEYWORD').map((t) => t.value);
    assert.deepEqual(keywords, ['const', 'int', 'float', 'char', 'if']);

    const ints = tokens.filter((t) => t.type === 'INTEGER_CONSTANT').map((t) => t.value);
    assert.deepEqual(ints, ['42', '10']);

    const floats = tokens.filter((t) => t.type === 'FLOAT_CONSTANT').map((t) => t.value);
    assert.deepEqual(floats, ['3.14']);

    const chars = tokens.filter((t) => t.type === 'CHAR_CONSTANT').map((t) => t.value);
    assert.deepEqual(chars, ["'A'"]);

    const ops = tokens.filter((t) => t.type === 'OPERATOR').map((t) => t.value);
    assert.deepEqual(ops, ['=', '=', '=', '>=', '++']);
  });

  it('2. Invalid token detection (invalid char, bad identifier, unterminated char)', () => {
    const badChar = tokenize('int a = 10 @ 2;');
    assert.ok(badChar.errors.length > 0);
    assert.equal(badChar.errors[0].type, 'LexicalError');

    const badIdent = tokenize('int 123abc = 5;');
    assert.ok(badIdent.errors.length > 0);
    assert.match(badIdent.errors[0].description, /cannot begin with a digit/i);

    const badCharLit = tokenize("char c = 'a;");
    assert.ok(badCharLit.errors.length > 0);
    assert.equal(badCharLit.errors[0].type, 'LexicalError');
  });

  it('3. Syntax validation (missing semicolon, unmatched braces, unmatched parens)', () => {
    const missingSemi = compileSource('int a;\na = 10\nreturn a;');
    assert.equal(missingSemi.success, false);
    assert.equal(missingSemi.failedPhase, 'syntax');
    assert.equal(missingSemi.intermediate_code.length, 0);

    const unmatchedBrace = compileSource('int a;\na = 1;\nif (a < 5) { a = 2;');
    assert.equal(unmatchedBrace.success, false);
    assert.equal(unmatchedBrace.failedPhase, 'syntax');

    const unmatchedParen = compileSource('int a;\na = (1 + 2;');
    assert.equal(unmatchedParen.success, false);
    assert.equal(unmatchedParen.failedPhase, 'syntax');
  });

  it('4. AST generation and expression precedence parsing', () => {
    const { tokens } = tokenize('int a, b, c; c = a + b * 2;');
    const { ast, errors } = parse(tokens);
    assert.equal(errors.length, 0);
    assert.ok(ast);
    assert.equal(ast.type, 'Program');
    assert.equal(ast.body?.length, 2);

    const assignStmt = ast.body![1];
    assert.equal(assignStmt.type, 'ExpressionStatement');
    const assignExpr = assignStmt.expression!;
    assert.equal(assignExpr.type, 'AssignmentExpression');
    const rhs = assignExpr.right!;
    // Addition must be outer, multiplication inner (higher precedence)
    assert.equal(rhs.type, 'BinaryExpression');
    assert.equal(rhs.operator, '+');
    assert.equal(rhs.right?.type, 'BinaryExpression');
    assert.equal(rhs.right?.operator, '*');
  });

  it('5. Semantic validation (undeclared var, duplicate decl, const reassignment, div by 0)', () => {
    const undeclared = compileSource('a = 10; return a;');
    assert.equal(undeclared.success, false);
    assert.equal(undeclared.failedPhase, 'semantic');

    const duplicate = compileSource('int a; int a; return a;');
    assert.equal(duplicate.success, false);
    assert.equal(duplicate.failedPhase, 'semantic');

    const constWrite = compileSource('const int k = 5; k = 6; return k;');
    assert.equal(constWrite.success, false);
    assert.equal(constWrite.failedPhase, 'semantic');

    const divZero = compileSource('int a; a = 10 / 0; return a;');
    assert.equal(divZero.success, false);
    assert.equal(divZero.failedPhase, 'semantic');
  });

  it('6. Intermediate code generation (Three-Address Code)', () => {
    const src = `int a, b, c;
a = 10;
b = 20;
c = a + b * 2;`;
    const { tokens } = tokenize(src);
    const { ast } = parse(tokens);
    assert.ok(ast);
    assert.equal(analyzeSemantics(ast).length, 0);
    const tac = generateIntermediateCode(ast);
    const texts = tac.instructions.map((i) => i.text);
    assert.deepEqual(texts, [
      'a = 10',
      'b = 20',
      't1 = b * 2',
      't2 = a + t1',
      'c = t2',
    ]);
  });

  it('7. Peephole optimization: constant folding, algebraic/mul/div simplification, strength reduction, redundant assign', () => {
    const src = `int a, b, c, d, e;
a = 10 * 2;
b = a + 0;
c = b * 1;
d = c / 1;
e = d * 2;
c = e;
e = c;
return e;`;
    const res = compileSource(src);
    assert.equal(res.success, true);
    assert.ok(res.peephole_report);

    const ruleNames = new Set(res.peephole_report.transformations.map((t) => t.ruleName));
    assert.ok(ruleNames.has('Constant Folding'));
    assert.ok(ruleNames.has('Algebraic Simplification'));
    assert.ok(ruleNames.has('Multiplication Simplification'));
    assert.ok(ruleNames.has('Division Simplification'));
    assert.ok(ruleNames.has('Strength Reduction'));
    assert.ok(ruleNames.has('Redundant Assignment Removal'));

    // Verify strength reduction emitted `d + d`
    assert.ok(
      res.peephole_optimized_code.some((inst) => inst.op === 'ADD' && inst.arg1 === 'd' && inst.arg2 === 'd'),
    );
    // Verify constant folding emitted 20
    assert.ok(res.peephole_optimized_code.some((inst) => inst.arg1 === '20'));
  });

  it('8. Dead-code elimination: unused variables, dead stores, unreachable code after return', () => {
    const src = `int a, b, c;
a = 10;
b = 20;
c = 30;
a = a + 5;
return a;
a = 999;`;
    const res = compileSource(src);
    assert.equal(res.success, true);
    assert.ok(res.dead_code_report);

    // Unused variables b and c detected
    assert.deepEqual(res.dead_code_report.unusedVariables.sort(), ['b', 'c']);
    // Live instructions should NOT reference b, c, or 999
    const liveTexts = res.dead_code_eliminated_code.map((i) => i.text);
    assert.ok(!liveTexts.some((t) => t.includes('b') || t.includes('c') || t.includes('999')));
    assert.ok(liveTexts.some((t) => t === 'return a'));
    assert.ok(res.optimization.reduction_percentage > 0);
  });

  it('9. Target code generation produces EduMCU-16 pseudo-assembly with registers and control flow', () => {
    const res = compileSource(`int i, sum;
i = 0;
sum = 0;
while (i < 5) {
    sum = sum + i;
    i = i + 1;
}
return sum;`);
    assert.equal(res.success, true);
    assert.ok(res.target_report);
    assert.equal(res.target_report.isExecutableMachineCode, false);
    assert.ok(res.target_report.registersUsed.length > 0);

    const opcodes = new Set(res.target_code.map((i) => i.opcode));
    assert.ok(opcodes.has('JMP'));
    assert.ok(opcodes.has('JZ'));
    assert.ok(opcodes.has('ADD'));
    assert.ok(opcodes.has('RET'));
  });

  it('10. Empty program & all curated examples compile cleanly with safe zero-division metrics', () => {
    const emptyRes = compileSource('');
    assert.equal(emptyRes.success, true);
    assert.equal(emptyRes.optimization.original_instructions, 0);
    assert.equal(emptyRes.optimization.reduction_percentage, 0);

    for (const ex of EXAMPLE_PROGRAMS) {
      const result = compileSource(ex.code);
      assert.equal(
        result.success,
        true,
        `Example "${ex.title}" failed: ${JSON.stringify(result.errors)}`,
      );
      assert.ok(result.tokens.length > 0);
      assert.ok(result.target_code.length > 0);
    }

    // Also verify standalone peephole + deadCode + targetGenerator chain
    const { tokens } = tokenize('int x; x = 2 + 3; return x;');
    const { ast } = parse(tokens);
    const tac = generateIntermediateCode(ast!);
    const peep = runPeepholeOptimization(tac.instructions);
    const dce = runDeadCodeElimination(peep.optimizedInstructions, tac.declaredVariables);
    const target = generateTargetCode(dce.liveInstructions);
    assert.ok(target.instructions.some((i) => i.operands.includes('#5')));
  });

  it('11. Semantic preservation: TAC VM produces identical outputs before and after optimization', () => {
    const runTacVm = (
      insts: Array<{ op: string; result?: string; arg1?: string; arg2?: string; label?: string }>,
    ): number | null => {
      const env = new Map<string, number>();
      const labels = new Map<string, number>();
      insts.forEach((inst, idx) => {
        if (inst.op === 'LABEL' && inst.label) labels.set(inst.label, idx);
      });
      const val = (operand?: string): number => {
        if (operand === undefined) return 0;
        const n = Number(operand);
        return Number.isFinite(n) ? n : (env.get(operand) ?? 0);
      };
      let pc = 0;
      let steps = 0;
      while (pc >= 0 && pc < insts.length) {
        if (++steps > 5000) throw new Error('TAC VM step limit exceeded');
        const inst = insts[pc];
        switch (inst.op) {
          case 'LABEL': pc++; break;
          case 'GOTO': pc = labels.get(inst.label!)!; break;
          case 'IF_FALSE': pc = val(inst.arg1) === 0 ? labels.get(inst.label!)! : pc + 1; break;
          case 'IF_TRUE': pc = val(inst.arg1) !== 0 ? labels.get(inst.label!)! : pc + 1; break;
          case 'RETURN': return val(inst.arg1);
          case 'ASSIGN': env.set(inst.result!, val(inst.arg1)); pc++; break;
          case 'NEG': env.set(inst.result!, -val(inst.arg1)); pc++; break;
          case 'NOT': env.set(inst.result!, val(inst.arg1) === 0 ? 1 : 0); pc++; break;
          case 'ADD': env.set(inst.result!, val(inst.arg1) + val(inst.arg2)); pc++; break;
          case 'SUB': env.set(inst.result!, val(inst.arg1) - val(inst.arg2)); pc++; break;
          case 'MUL': env.set(inst.result!, val(inst.arg1) * val(inst.arg2)); pc++; break;
          case 'DIV': env.set(inst.result!, Math.trunc(val(inst.arg1) / val(inst.arg2))); pc++; break;
          case 'MOD': env.set(inst.result!, val(inst.arg1) % val(inst.arg2)); pc++; break;
          case 'EQ': env.set(inst.result!, val(inst.arg1) === val(inst.arg2) ? 1 : 0); pc++; break;
          case 'NEQ': env.set(inst.result!, val(inst.arg1) !== val(inst.arg2) ? 1 : 0); pc++; break;
          case 'LT': env.set(inst.result!, val(inst.arg1) < val(inst.arg2) ? 1 : 0); pc++; break;
          case 'GT': env.set(inst.result!, val(inst.arg1) > val(inst.arg2) ? 1 : 0); pc++; break;
          case 'LTE': env.set(inst.result!, val(inst.arg1) <= val(inst.arg2) ? 1 : 0); pc++; break;
          case 'GTE': env.set(inst.result!, val(inst.arg1) >= val(inst.arg2) ? 1 : 0); pc++; break;
          default: pc++; break;
        }
      }
      return null;
    };

    const cases: Array<{ src: string; expected: number }> = [
      { src: 'int a, b, c; a = 10; b = 20; c = (a + b) * 2 + 0; return c;', expected: 60 },
      { src: 'int a, b, c; a = 10 + 20; b = 999; c = a * 2 / 1; return c;', expected: 60 },
      { src: 'int x, y; y = 12 * 1; x = y; y = x; return x; x = 500;', expected: 12 },
      { src: 'int a, b; a = 10; b = 20; if (a < b) { a = a + 5; } else { a = 0; } return a;', expected: 15 },
      { src: 'int i, sum; i = 0; sum = 0; while (i < 5) { sum = sum + i; i = i + 1; } return sum;', expected: 10 },
      { src: 'int i, duty, unused; duty = 0; unused = 7; for (i = 0; i < 4; i = i + 1) { duty = duty + 1 * 2; } return duty;', expected: 8 },
    ];

    for (const tc of cases) {
      const res = compileSource(tc.src);
      assert.equal(res.success, true);
      assert.equal(runTacVm(res.intermediate_code), tc.expected);
      assert.equal(runTacVm(res.peephole_optimized_code), tc.expected);
      assert.equal(runTacVm(res.dead_code_eliminated_code), tc.expected);
    }
  });
});
