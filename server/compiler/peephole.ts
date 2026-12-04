import type {
  PeepholeReport,
  PeepholeTransformation,
  TACInstruction,
  TACOp,
} from '../../shared/compilerTypes.ts';
import { formatTACInstruction } from './intermediate.ts';

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

function isNumericConstant(val: string | undefined): boolean {
  if (!val) return false;
  return /^-?\d+(\.\d+)?$/.test(val);
}

function isIntegerConstant(val: string | undefined): boolean {
  if (!val) return false;
  return /^-?\d+$/.test(val);
}

function isTempVar(name: string | undefined): boolean {
  return Boolean(name && /^t\d+$/.test(name));
}

function makeInst(
  base: Omit<TACInstruction, 'text'>,
): TACInstruction {
  return {
    ...base,
    text: formatTACInstruction(base),
  };
}

function countTempReads(instructions: TACInstruction[], tempName: string): number {
  let count = 0;
  for (const inst of instructions) {
    if (inst.arg1 === tempName) count++;
    if (inst.arg2 === tempName) count++;
  }
  return count;
}

function isBinaryPureOp(op: TACOp): boolean {
  return (
    op === 'ADD' ||
    op === 'SUB' ||
    op === 'MUL' ||
    op === 'DIV' ||
    op === 'MOD' ||
    op === 'EQ' ||
    op === 'NEQ' ||
    op === 'LT' ||
    op === 'GT' ||
    op === 'LTE' ||
    op === 'GTE' ||
    op === 'AND' ||
    op === 'OR'
  );
}

function foldBinaryConstants(
  op: TACOp,
  aStr: string,
  bStr: string,
): { ok: true; value: string } | { ok: false } {
  const isFloat = aStr.includes('.') || bStr.includes('.');
  const a = Number(aStr);
  const b = Number(bStr);

  if (!Number.isFinite(a) || !Number.isFinite(b)) return { ok: false };

  let res: number;
  switch (op) {
    case 'ADD':
      res = a + b;
      break;
    case 'SUB':
      res = a - b;
      break;
    case 'MUL':
      res = a * b;
      break;
    case 'DIV':
      // Never fold division by zero
      if (b === 0) return { ok: false };
      res = isFloat ? a / b : Math.trunc(a / b);
      break;
    case 'MOD':
      if (b === 0 || isFloat) return { ok: false };
      res = a % b;
      break;
    case 'EQ':
      return { ok: true, value: a === b ? '1' : '0' };
    case 'NEQ':
      return { ok: true, value: a !== b ? '1' : '0' };
    case 'LT':
      return { ok: true, value: a < b ? '1' : '0' };
    case 'GT':
      return { ok: true, value: a > b ? '1' : '0' };
    case 'LTE':
      return { ok: true, value: a <= b ? '1' : '0' };
    case 'GTE':
      return { ok: true, value: a >= b ? '1' : '0' };
    case 'AND':
      return { ok: true, value: a !== 0 && b !== 0 ? '1' : '0' };
    case 'OR':
      return { ok: true, value: a !== 0 || b !== 0 ? '1' : '0' };
    default:
      return { ok: false };
  }

  if (!Number.isFinite(res)) return { ok: false };

  // Guard 32-bit signed integer overflow for integer expressions
  if (!isFloat && (res < INT32_MIN || res > INT32_MAX)) {
    return { ok: false };
  }

  const formatted = isFloat
    ? Number(res.toPrecision(10)).toString()
    : String(Math.trunc(res));
  return { ok: true, value: formatted };
}

/**
 * Peephole Optimization Engine.
 * Iteratively slides small inspection windows (1-2 instructions) across TAC,
 * applying semantics-preserving rules:
 *  - Rule 1: Redundant Assignment Removal (a = b; b = a -> a = b; and a = a removal)
 *  - Rule 2: Constant Folding (t1 = 10 * 2 -> t1 = 20)
 *  - Rule 3: Algebraic Simplification (t1 = a + 0 -> t1 = a, a - 0 -> a, a - a -> 0)
 *  - Rule 4: Multiplication Simplification (t1 = a * 1 -> t1 = a, a * 0 -> 0)
 *  - Rule 5: Division Simplification (t1 = a / 1 -> t1 = a)
 *  - Rule 6: Redundant Operations & Single-Use Temporary Copy Collapse
 *  - Rule 7: Strength Reduction (t1 = a * 2 -> t1 = a + a)
 */
export function runPeepholeOptimization(
  originalInstructions: TACInstruction[],
): PeepholeReport {
  const originalCopy = originalInstructions.map((inst) => ({ ...inst }));
  let current = originalInstructions.map((inst) => ({ ...inst }));
  const transformations: PeepholeTransformation[] = [];
  const rulesSummary: Record<string, number> = {};

  const recordRule = (
    ruleId: string,
    ruleName: string,
    lineIndex: number,
    originals: string[],
    optimized: string | null,
    reason: string,
  ) => {
    transformations.push({
      ruleId,
      ruleName,
      lineIndex,
      originalInstructions: originals,
      optimizedInstruction: optimized,
      reason,
    });
    rulesSummary[ruleName] = (rulesSummary[ruleName] ?? 0) + 1;
  };

  let changed = true;
  let iteration = 0;
  const MAX_ITERATIONS = 12;

  while (changed && iteration < MAX_ITERATIONS) {
    changed = false;
    iteration++;
    const nextList: TACInstruction[] = [];

    for (let i = 0; i < current.length; i++) {
      const inst = current[i];
      const nextInst = i + 1 < current.length ? current[i + 1] : null;

      // Rule 1a: Self-assignment elimination (a = a)
      if (inst.op === 'ASSIGN' && inst.result && inst.result === inst.arg1) {
        recordRule(
          'Rule 1',
          'Redundant Assignment Removal',
          i + 1,
          [inst.text],
          null,
          `Removed self-assignment "${inst.text}" with no observable effect.`,
        );
        changed = true;
        continue;
      }

      // Rule 1b: Mirror redundant assignment (a = b; b = a -> a = b)
      if (
        inst.op === 'ASSIGN' &&
        nextInst &&
        nextInst.op === 'ASSIGN' &&
        inst.result &&
        inst.arg1 &&
        !isNumericConstant(inst.arg1) &&
        nextInst.result === inst.arg1 &&
        nextInst.arg1 === inst.result
      ) {
        nextList.push(inst);
        recordRule(
          'Rule 1',
          'Redundant Assignment Removal',
          i + 1,
          [inst.text, nextInst.text],
          inst.text,
          `Data-flow window confirms "${nextInst.result}" already equals "${inst.result}" immediately after "${inst.text}".`,
        );
        i++; // skip redundant second instruction
        changed = true;
        continue;
      }

      // Rule 2: Constant Folding (Binary)
      if (
        isBinaryPureOp(inst.op) &&
        inst.result &&
        isNumericConstant(inst.arg1) &&
        isNumericConstant(inst.arg2)
      ) {
        const folded = foldBinaryConstants(inst.op, inst.arg1!, inst.arg2!);
        if (folded.ok) {
          const replacement = makeInst({
            id: inst.id,
            op: 'ASSIGN',
            result: inst.result,
            arg1: folded.value,
            sourceLine: inst.sourceLine,
          });
          recordRule(
            'Rule 2',
            'Constant Folding',
            i + 1,
            [inst.text],
            replacement.text,
            `Evaluated compile-time constant expression "${inst.arg1} ${inst.op} ${inst.arg2}" to ${folded.value}.`,
          );
          nextList.push(replacement);
          changed = true;
          continue;
        }
      }

      // Rule 2b: Constant Folding (Unary NEG / NOT)
      if (
        (inst.op === 'NEG' || inst.op === 'NOT') &&
        inst.result &&
        isNumericConstant(inst.arg1)
      ) {
        const num = Number(inst.arg1);
        const foldedVal =
          inst.op === 'NEG' ? String(-num) : num === 0 ? '1' : '0';
        const replacement = makeInst({
          id: inst.id,
          op: 'ASSIGN',
          result: inst.result,
          arg1: foldedVal,
          sourceLine: inst.sourceLine,
        });
        recordRule(
          'Rule 2',
          'Constant Folding',
          i + 1,
          [inst.text],
          replacement.text,
          `Evaluated unary constant operation to ${foldedVal}.`,
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      // Rule 3 & Rule 6: Algebraic Simplification & Redundant Temp Identity Ops (+ 0, - 0, x - x)
      if (inst.op === 'ADD' && inst.result && (inst.arg2 === '0' || inst.arg1 === '0')) {
        const kept = inst.arg2 === '0' ? inst.arg1! : inst.arg2!;
        const replacement = makeInst({
          id: inst.id,
          op: 'ASSIGN',
          result: inst.result,
          arg1: kept,
          sourceLine: inst.sourceLine,
        });
        const isRedundantTempOp = isTempVar(inst.result) && isTempVar(kept);
        recordRule(
          isRedundantTempOp ? 'Rule 6' : 'Rule 3',
          isRedundantTempOp ? 'Redundant Operation Removal' : 'Algebraic Simplification',
          i + 1,
          [inst.text],
          replacement.text,
          `Adding 0 to "${kept}" is an additive identity operation.`,
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      if (inst.op === 'SUB' && inst.result && inst.arg2 === '0') {
        const replacement = makeInst({
          id: inst.id,
          op: 'ASSIGN',
          result: inst.result,
          arg1: inst.arg1!,
          sourceLine: inst.sourceLine,
        });
        const isRedundantTempOp = isTempVar(inst.result) && isTempVar(inst.arg1);
        recordRule(
          isRedundantTempOp ? 'Rule 6' : 'Rule 3',
          isRedundantTempOp ? 'Redundant Operation Removal' : 'Algebraic Simplification',
          i + 1,
          [inst.text],
          replacement.text,
          `Subtracting 0 from "${inst.arg1}" preserves the operand unchanged.`,
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      if (inst.op === 'SUB' && inst.result && inst.arg1 && inst.arg1 === inst.arg2) {
        const replacement = makeInst({
          id: inst.id,
          op: 'ASSIGN',
          result: inst.result,
          arg1: '0',
          sourceLine: inst.sourceLine,
        });
        recordRule(
          'Rule 3',
          'Algebraic Simplification',
          i + 1,
          [inst.text],
          replacement.text,
          `Subtracting "${inst.arg1}" from itself always yields 0.`,
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      // Rule 4: Multiplication Simplification (* 1, * 0)
      if (inst.op === 'MUL' && inst.result && (inst.arg2 === '1' || inst.arg1 === '1')) {
        const kept = inst.arg2 === '1' ? inst.arg1! : inst.arg2!;
        const replacement = makeInst({
          id: inst.id,
          op: 'ASSIGN',
          result: inst.result,
          arg1: kept,
          sourceLine: inst.sourceLine,
        });
        recordRule(
          'Rule 4',
          'Multiplication Simplification',
          i + 1,
          [inst.text],
          replacement.text,
          `Multiplying "${kept}" by 1 is a multiplicative identity.`,
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      if (inst.op === 'MUL' && inst.result && (inst.arg2 === '0' || inst.arg1 === '0')) {
        const replacement = makeInst({
          id: inst.id,
          op: 'ASSIGN',
          result: inst.result,
          arg1: '0',
          sourceLine: inst.sourceLine,
        });
        recordRule(
          'Rule 4',
          'Multiplication Simplification',
          i + 1,
          [inst.text],
          replacement.text,
          'Multiplying a pure operand by 0 yields constant 0.',
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      // Rule 5: Division Simplification (/ 1) — strictly never touches / 0
      if (inst.op === 'DIV' && inst.result && inst.arg2 === '1') {
        const replacement = makeInst({
          id: inst.id,
          op: 'ASSIGN',
          result: inst.result,
          arg1: inst.arg1!,
          sourceLine: inst.sourceLine,
        });
        recordRule(
          'Rule 5',
          'Division Simplification',
          i + 1,
          [inst.text],
          replacement.text,
          `Dividing "${inst.arg1}" by 1 leaves its value unchanged.`,
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      // Rule 7: Strength Reduction (a * 2 -> a + a, 2 * a -> a + a)
      if (
        inst.op === 'MUL' &&
        inst.result &&
        ((inst.arg2 === '2' && !isNumericConstant(inst.arg1)) ||
          (inst.arg1 === '2' && !isNumericConstant(inst.arg2)))
      ) {
        const operand = inst.arg2 === '2' ? inst.arg1! : inst.arg2!;
        const replacement = makeInst({
          id: inst.id,
          op: 'ADD',
          result: inst.result,
          arg1: operand,
          arg2: operand,
          sourceLine: inst.sourceLine,
        });
        recordRule(
          'Rule 7',
          'Strength Reduction',
          i + 1,
          [inst.text],
          replacement.text,
          `Replaced expensive multiplication "${operand} * 2" with cheaper addition "${operand} + ${operand}".`,
        );
        nextList.push(replacement);
        changed = true;
        continue;
      }

      // Rule 6b: Single-Use Temporary Copy Collapse (t1 = expr; x = t1 -> x = expr)
      if (
        nextInst &&
        nextInst.op === 'ASSIGN' &&
        inst.result &&
        isTempVar(inst.result) &&
        nextInst.arg1 === inst.result &&
        !inst.hasSideEffect &&
        (inst.op === 'ASSIGN' || isBinaryPureOp(inst.op) || inst.op === 'NEG' || inst.op === 'NOT') &&
        countTempReads(current, inst.result) === 1
      ) {
        // Safe to write directly into nextInst.result because tN is read nowhere else
        const replacement = makeInst({
          ...inst,
          id: nextInst.id,
          result: nextInst.result,
          sourceLine: nextInst.sourceLine ?? inst.sourceLine,
        });
        recordRule(
          'Rule 6',
          'Redundant Operation Removal',
          i + 1,
          [inst.text, nextInst.text],
          replacement.text,
          `Collapsed single-use temporary "${inst.result}" directly into "${nextInst.result}".`,
        );
        nextList.push(replacement);
        i++; // consume nextInst
        changed = true;
        continue;
      }

      // Rule 6c: Constant/Copy forwarding across adjacent pure temporary into return (t1 = x; return t1 -> return x)
      if (
        inst.op === 'ASSIGN' &&
        nextInst &&
        nextInst.op === 'RETURN' &&
        inst.result &&
        isTempVar(inst.result) &&
        nextInst.arg1 === inst.result &&
        countTempReads(current, inst.result) === 1
      ) {
        const replacement = makeInst({
          id: nextInst.id,
          op: 'RETURN',
          arg1: inst.arg1,
          sourceLine: nextInst.sourceLine ?? inst.sourceLine,
          hasSideEffect: true,
        });
        recordRule(
          'Rule 6',
          'Redundant Operation Removal',
          i + 1,
          [inst.text, nextInst.text],
          replacement.text,
          `Eliminated redundant temporary "${inst.result}" before return.`,
        );
        nextList.push(replacement);
        i++;
        changed = true;
        continue;
      }

      // Keep untouched integer constant check quiet
      if (isIntegerConstant(inst.arg1) && false) {
        // unreachable noop
      }

      nextList.push(inst);
    }

    current = nextList.map((inst, idx) => ({ ...inst, id: idx + 1 }));
  }

  return {
    originalInstructions: originalCopy,
    optimizedInstructions: current,
    transformations,
    instructionsBefore: originalCopy.length,
    instructionsAfter: current.length,
    rulesSummary,
  };
}
