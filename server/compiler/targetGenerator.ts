import type {
  TACInstruction,
  TargetCodeReport,
  TargetInstruction,
} from '../../shared/compilerTypes.ts';

export interface TargetBackend {
  readonly architectureName: string;
  readonly architectureNote: string;
  readonly isExecutableMachineCode: boolean;
  generate(instructions: TACInstruction[]): TargetCodeReport;
}

function isImmediate(operand: string | undefined): boolean {
  if (!operand) return false;
  return /^-?\d+(\.\d+)?$/.test(operand) || /^'.*'$/.test(operand);
}

function isTemp(operand: string | undefined): boolean {
  return Boolean(operand && /^t\d+$/.test(operand));
}

function formatImm(operand: string): string {
  return `#${operand}`;
}

/**
 * EduMCU-16 Educational Pseudo-Assembly Backend.
 * Generates clean, register-based RISC-style pseudo-assembly instructions
 * from optimized Three-Address Code. Designed behind the `TargetBackend` interface
 * so real microcontroller backends (AVR, ARM Cortex-M, PIC) can be added cleanly.
 */
export class EduMCU16Backend implements TargetBackend {
  readonly architectureName = 'EduMCU-16 Educational Pseudo-Assembly';
  readonly architectureNote =
    'Educational pseudo-assembly ISA designed for compiler instruction teaching. Not executable machine code for AVR, ARM, or PIC microcontrollers.';
  readonly isExecutableMachineCode = false;

  generate(instructions: TACInstruction[]): TargetCodeReport {
    const out: TargetInstruction[] = [];
    const registerMap = new Map<string, string>(); // var/temp -> R1..R8
    const usedRegisters = new Set<string>();
    const MAX_REGS = 8;
    let nextRegIdx = 0;
    let lineNo = 1;

    const emit = (
      opcode: string,
      operands: string[],
      comment?: string,
      label?: string,
    ) => {
      let text: string;
      if (label && !opcode) {
        text = `${label}:`;
      } else {
        const opsPart = operands.length > 0 ? ` ${operands.join(', ')}` : '';
        const core = `${opcode}${opsPart}`;
        text = comment ? `${core.padEnd(26)} ; ${comment}` : core;
      }

      out.push({
        lineNumber: lineNo++,
        label,
        opcode,
        operands,
        comment,
        text,
      });
    };

    const allocRegister = (symbol: string): string => {
      const existing = registerMap.get(symbol);
      if (existing) return existing;

      // Pick first unused register R1..R8, or round-robin evict
      let chosen: string | null = null;
      for (let r = 1; r <= MAX_REGS; r++) {
        const regName = `R${r}`;
        const inUse = [...registerMap.values()].includes(regName);
        if (!inUse) {
          chosen = regName;
          break;
        }
      }

      if (!chosen) {
        const regNum = (nextRegIdx % MAX_REGS) + 1;
        nextRegIdx++;
        chosen = `R${regNum}`;
        // Evict old owner
        for (const [k, v] of registerMap.entries()) {
          if (v === chosen) {
            registerMap.delete(k);
          }
        }
      }

      registerMap.set(symbol, chosen);
      usedRegisters.add(chosen);
      return chosen;
    };

    const loadOperandToReg = (operand: string, preferredReg?: string): string => {
      const mapped = registerMap.get(operand);
      if (mapped) return mapped;

      const reg = preferredReg ?? allocRegister(operand);
      usedRegisters.add(reg);

      if (isImmediate(operand)) {
        emit('MOV', [reg, formatImm(operand)], `load immediate ${operand}`);
      } else {
        emit('LOAD', [reg, operand], `load variable ${operand}`);
      }
      return reg;
    };

    const clearRegistersAtBarrier = () => {
      registerMap.clear();
    };

    const ARITH_OPCODE: Record<string, string> = {
      ADD: 'ADD',
      SUB: 'SUB',
      MUL: 'MUL',
      DIV: 'DIV',
      MOD: 'MOD',
      AND: 'AND',
      OR: 'OR',
    };

    const CMP_SET_OPCODE: Record<string, string> = {
      EQ: 'SETEQ',
      NEQ: 'SETNE',
      LT: 'SETLT',
      GT: 'SETGT',
      LTE: 'SETLE',
      GTE: 'SETGE',
    };

    for (const inst of instructions) {
      switch (inst.op) {
        case 'FUNC_BEGIN': {
          clearRegistersAtBarrier();
          emit('', [], undefined, inst.label ?? 'main');
          emit('PUSH', ['FP'], `prologue for ${inst.label ?? 'main'}`);
          break;
        }

        case 'FUNC_END': {
          emit('POP', ['FP'], `epilogue for ${inst.label ?? 'main'}`);
          emit('HALT', [], 'end of function');
          clearRegistersAtBarrier();
          break;
        }

        case 'LABEL': {
          clearRegistersAtBarrier();
          emit('', [], undefined, inst.label ?? 'L0');
          break;
        }

        case 'GOTO': {
          emit('JMP', [inst.label ?? 'L0'], 'unconditional jump');
          clearRegistersAtBarrier();
          break;
        }

        case 'IF_FALSE': {
          const cond = inst.arg1 ?? '0';
          const reg = loadOperandToReg(cond);
          emit('CMP', [reg, '#0'], `test condition ${cond}`);
          emit('JZ', [inst.label ?? 'L0'], `branch if false to ${inst.label}`);
          break;
        }

        case 'IF_TRUE': {
          const cond = inst.arg1 ?? '0';
          const reg = loadOperandToReg(cond);
          emit('CMP', [reg, '#0'], `test condition ${cond}`);
          emit('JNZ', [inst.label ?? 'L0'], `branch if true to ${inst.label}`);
          break;
        }

        case 'ASSIGN': {
          const target = inst.result ?? 'r';
          const src = inst.arg1 ?? '0';

          if (isImmediate(src)) {
            const reg = allocRegister(target);
            emit('MOV', [reg, formatImm(src)], `${target} = ${src}`);
            if (!isTemp(target)) {
              emit('STORE', [target, reg], `commit ${target} to memory`);
            }
          } else {
            const srcReg = registerMap.get(src);
            if (srcReg) {
              if (!isTemp(target)) {
                emit('STORE', [target, srcReg], `${target} = ${src}`);
                registerMap.set(target, srcReg);
              } else {
                const dstReg = allocRegister(target);
                if (dstReg !== srcReg) {
                  emit('MOV', [dstReg, srcReg], `${target} = ${src}`);
                }
              }
            } else {
              const dstReg = allocRegister(target);
              emit('LOAD', [dstReg, src], `load ${src}`);
              if (!isTemp(target)) {
                emit('STORE', [target, dstReg], `${target} = ${src}`);
              }
            }
          }
          break;
        }

        case 'NEG': {
          const target = inst.result ?? 'r';
          const src = inst.arg1 ?? '0';
          const reg = allocRegister(target);
          if (isImmediate(src)) {
            emit('MOV', [reg, formatImm(src)]);
          } else {
            const existing = registerMap.get(src);
            if (existing && existing !== reg) {
              emit('MOV', [reg, existing]);
            } else if (!existing) {
              emit('LOAD', [reg, src]);
            }
          }
          emit('NEG', [reg], `${target} = -${src}`);
          if (!isTemp(target)) {
            emit('STORE', [target, reg], `store ${target}`);
          }
          break;
        }

        case 'NOT': {
          const target = inst.result ?? 'r';
          const src = inst.arg1 ?? '0';
          const reg = allocRegister(target);
          if (isImmediate(src)) {
            emit('MOV', [reg, formatImm(src)]);
          } else {
            const existing = registerMap.get(src);
            if (existing && existing !== reg) {
              emit('MOV', [reg, existing]);
            } else if (!existing) {
              emit('LOAD', [reg, src]);
            }
          }
          emit('NOT', [reg], `${target} = !${src}`);
          if (!isTemp(target)) {
            emit('STORE', [target, reg], `store ${target}`);
          }
          break;
        }

        case 'ARRAY_LOAD': {
          const target = inst.result ?? 't0';
          const arr = inst.arg1 ?? 'arr';
          const idx = inst.arg2 ?? '0';
          const dstReg = allocRegister(target);
          const idxOp = isImmediate(idx) ? formatImm(idx) : loadOperandToReg(idx);
          emit('LOADI', [dstReg, `${arr}[${idxOp}]`], `${target} = ${arr}[${idx}]`);
          break;
        }

        case 'ARRAY_STORE': {
          const arr = inst.result ?? 'arr';
          const idx = inst.arg1 ?? '0';
          const val = inst.arg2 ?? '0';
          const valReg = loadOperandToReg(val);
          const idxOp = isImmediate(idx) ? formatImm(idx) : loadOperandToReg(idx);
          emit('STOREI', [`${arr}[${idxOp}]`, valReg], `${arr}[${idx}] = ${val}`);
          break;
        }

        case 'PARAM': {
          const arg = inst.arg1 ?? '0';
          const op = isImmediate(arg) ? formatImm(arg) : loadOperandToReg(arg);
          emit('PUSH', [op], `push parameter ${arg}`);
          break;
        }

        case 'CALL': {
          emit('CALL', [inst.arg1 ?? 'fn', formatImm(inst.arg2 ?? '0')], `call ${inst.arg1}`);
          if (inst.result) {
            const dstReg = allocRegister(inst.result);
            emit('MOV', [dstReg, 'R0'], `capture return value in ${inst.result}`);
          }
          break;
        }

        case 'RETURN': {
          if (inst.arg1 !== undefined) {
            if (isImmediate(inst.arg1)) {
              emit('MOV', ['R0', formatImm(inst.arg1)], `return ${inst.arg1}`);
            } else {
              const srcReg = registerMap.get(inst.arg1);
              if (srcReg) {
                emit('MOV', ['R0', srcReg], `return ${inst.arg1}`);
              } else {
                emit('LOAD', ['R0', inst.arg1], `return ${inst.arg1}`);
              }
            }
            usedRegisters.add('R0');
          }
          emit('RET', [], 'return to caller');
          break;
        }

        default: {
          const target = inst.result ?? 'r';
          const a1 = inst.arg1 ?? '0';
          const a2 = inst.arg2 ?? '0';

          // Arithmetic or Relational Binary Instruction
          const dstReg = allocRegister(target);

          // Load left operand into dstReg (preserve a2 if a2 is currently in another reg)
          const existingA1 = registerMap.get(a1);
          if (isImmediate(a1)) {
            emit('MOV', [dstReg, formatImm(a1)], `load ${a1}`);
          } else if (existingA1 && existingA1 !== dstReg) {
            emit('MOV', [dstReg, existingA1], `copy ${a1}`);
          } else if (!existingA1) {
            emit('LOAD', [dstReg, a1], `load ${a1}`);
          }

          let rhsOperand: string;
          if (isImmediate(a2)) {
            rhsOperand = formatImm(a2);
          } else if (a2 === a1) {
            rhsOperand = dstReg;
          } else {
            const existingA2 = registerMap.get(a2);
            if (existingA2 && existingA2 !== dstReg) {
              rhsOperand = existingA2;
            } else {
              const tmpReg = allocRegister(`__rhs_${a2}_${lineNo}`);
              emit('LOAD', [tmpReg, a2], `load ${a2}`);
              rhsOperand = tmpReg;
              registerMap.delete(`__rhs_${a2}_${lineNo}`);
            }
          }

          if (ARITH_OPCODE[inst.op]) {
            emit(ARITH_OPCODE[inst.op], [dstReg, rhsOperand], inst.text);
          } else if (CMP_SET_OPCODE[inst.op]) {
            emit('CMP', [dstReg, rhsOperand], inst.text);
            emit(CMP_SET_OPCODE[inst.op], [dstReg], `store comparison result in ${target}`);
          }

          registerMap.set(target, dstReg);
          if (!isTemp(target)) {
            emit('STORE', [target, dstReg], `store ${target}`);
          }
          break;
        }
      }
    }

    if (out.length === 0) {
      emit('NOP', [], 'empty program');
    }

    const registerAssignments: Array<{ register: string; symbol: string }> = [];
    const seenPairs = new Set<string>();
    for (const [sym, reg] of registerMap.entries()) {
      if (!sym.startsWith('__rhs_')) {
        const key = `${reg}:${sym}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          registerAssignments.push({ register: reg, symbol: sym });
        }
      }
    }
    if (usedRegisters.has('R0')) {
      registerAssignments.unshift({ register: 'R0', symbol: 'return value' });
    }

    const headerLines = [
      `; Architecture: ${this.architectureName}`,
      `; Notice: ${this.architectureNote}`,
      `; Registers Allocated: ${[...usedRegisters].sort().join(', ') || 'None'}`,
      '',
    ];

    const assemblyText =
      headerLines.join('\n') + out.map((i) => i.text).join('\n');

    return {
      architectureName: this.architectureName,
      architectureNote: this.architectureNote,
      isExecutableMachineCode: this.isExecutableMachineCode,
      registersUsed: [...usedRegisters].sort(),
      registerAssignments,
      instructions: out,
      assemblyText,
    };
  }
}

const defaultBackend: TargetBackend = new EduMCU16Backend();

export function generateTargetCode(
  instructions: TACInstruction[],
  backend: TargetBackend = defaultBackend,
): TargetCodeReport {
  return backend.generate(instructions);
}
