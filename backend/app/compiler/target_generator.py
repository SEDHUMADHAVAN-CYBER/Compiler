"""EduMCU-16 Educational Pseudo-Assembly Target Code Generator."""

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional, Set

from .ast_nodes import TACInstruction, TargetInstruction

IMM_RE = re.compile(r"^-?\d+(\.\d+)?$|^'.*'$")
TEMP_RE = re.compile(r"^t\d+$")
ARITH_OPCODES = {"ADD": "ADD", "SUB": "SUB", "MUL": "MUL", "DIV": "DIV", "MOD": "MOD", "AND": "AND", "OR": "OR"}
CMP_SET_OPCODES = {"EQ": "SETEQ", "NEQ": "SETNE", "LT": "SETLT", "GT": "SETGT", "LTE": "SETLE", "GTE": "SETGE"}


class TargetBackend(ABC):
    architecture_name: str
    architecture_note: str
    is_executable_machine_code: bool

    @abstractmethod
    def generate(self, instructions: List[TACInstruction]) -> Dict[str, Any]:
        raise NotImplementedError


class EduMCU16Backend(TargetBackend):
    architecture_name = "EduMCU-16 Educational Pseudo-Assembly"
    architecture_note = (
        "Educational pseudo-assembly ISA designed for compiler instruction teaching. "
        "Not executable machine code for AVR, ARM, or PIC microcontrollers."
    )
    is_executable_machine_code = False

    def generate(self, instructions: List[TACInstruction]) -> Dict[str, Any]:
        out: List[TargetInstruction] = []
        reg_map: Dict[str, str] = {}
        used_regs: Set[str] = set()
        max_regs = 8
        next_evict = 0
        line_no = 1

        def emit(opcode: str, operands: List[str], comment: Optional[str] = None, label: Optional[str] = None) -> None:
            nonlocal line_no
            if label and not opcode:
                text = f"{label}:"
            else:
                ops_part = f" {', '.join(operands)}" if operands else ""
                core = f"{opcode}{ops_part}"
                text = f"{core.ljust(26)} ; {comment}" if comment else core
            out.append(TargetInstruction(line_no, opcode, operands, text, label, comment))
            line_no += 1

        def alloc_reg(symbol: str) -> str:
            nonlocal next_evict
            if symbol in reg_map:
                return reg_map[symbol]
            in_use = set(reg_map.values())
            chosen: Optional[str] = None
            for r in range(1, max_regs + 1):
                candidate = f"R{r}"
                if candidate not in in_use:
                    chosen = candidate
                    break
            if chosen is None:
                chosen = f"R{(next_evict % max_regs) + 1}"
                next_evict += 1
                for k in [key for key, v in reg_map.items() if v == chosen]:
                    del reg_map[k]
            reg_map[symbol] = chosen
            used_regs.add(chosen)
            return chosen

        def load_op(opnd: str) -> str:
            if opnd in reg_map:
                return reg_map[opnd]
            reg = alloc_reg(opnd)
            if IMM_RE.match(opnd):
                emit("MOV", [reg, f"#{opnd}"], f"load immediate {opnd}")
            else:
                emit("LOAD", [reg, opnd], f"load variable {opnd}")
            return reg

        for inst in instructions:
            op = inst.op
            if op == "FUNC_BEGIN":
                reg_map.clear()
                emit("", [], label=inst.label or "main")
                emit("PUSH", ["FP"], f"prologue for {inst.label or 'main'}")
            elif op == "FUNC_END":
                emit("POP", ["FP"], f"epilogue for {inst.label or 'main'}")
                emit("HALT", [], "end of function")
                reg_map.clear()
            elif op == "LABEL":
                reg_map.clear()
                emit("", [], label=inst.label or "L0")
            elif op == "GOTO":
                emit("JMP", [inst.label or "L0"], "unconditional jump")
                reg_map.clear()
            elif op in ("IF_FALSE", "IF_TRUE"):
                cond = inst.arg1 or "0"
                reg = load_op(cond)
                emit("CMP", [reg, "#0"], f"test condition {cond}")
                emit("JZ" if op == "IF_FALSE" else "JNZ", [inst.label or "L0"], f"branch to {inst.label}")
            elif op == "ASSIGN":
                target = inst.result or "r"
                src = inst.arg1 or "0"
                if IMM_RE.match(src):
                    reg = alloc_reg(target)
                    emit("MOV", [reg, f"#{src}"], f"{target} = {src}")
                    if not TEMP_RE.match(target):
                        emit("STORE", [target, reg], f"commit {target} to memory")
                else:
                    src_reg = reg_map.get(src)
                    if src_reg:
                        if not TEMP_RE.match(target):
                            emit("STORE", [target, src_reg], f"{target} = {src}")
                            reg_map[target] = src_reg
                        else:
                            dst_reg = alloc_reg(target)
                            if dst_reg != src_reg:
                                emit("MOV", [dst_reg, src_reg], f"{target} = {src}")
                    else:
                        dst_reg = alloc_reg(target)
                        emit("LOAD", [dst_reg, src], f"load {src}")
                        if not TEMP_RE.match(target):
                            emit("STORE", [target, dst_reg], f"{target} = {src}")
            elif op in ("NEG", "NOT"):
                target, src = inst.result or "r", inst.arg1 or "0"
                reg = alloc_reg(target)
                if IMM_RE.match(src):
                    emit("MOV", [reg, f"#{src}"])
                elif src in reg_map and reg_map[src] != reg:
                    emit("MOV", [reg, reg_map[src]])
                elif src not in reg_map:
                    emit("LOAD", [reg, src])
                emit(op, [reg], inst.text)
                if not TEMP_RE.match(target):
                    emit("STORE", [target, reg], f"store {target}")
            elif op == "ARRAY_LOAD":
                dst = alloc_reg(inst.result or "t0")
                idx_op = f"#{inst.arg2}" if IMM_RE.match(inst.arg2 or "0") else load_op(inst.arg2 or "0")
                emit("LOADI", [dst, f"{inst.arg1}[{idx_op}]"], inst.text)
            elif op == "ARRAY_STORE":
                val_reg = load_op(inst.arg2 or "0")
                idx_op = f"#{inst.arg1}" if IMM_RE.match(inst.arg1 or "0") else load_op(inst.arg1 or "0")
                emit("STOREI", [f"{inst.result}[{idx_op}]", val_reg], inst.text)
            elif op == "PARAM":
                arg = inst.arg1 or "0"
                emit("PUSH", [f"#{arg}" if IMM_RE.match(arg) else load_op(arg)], f"push parameter {arg}")
            elif op == "CALL":
                emit("CALL", [inst.arg1 or "fn", f"#{inst.arg2 or '0'}"], f"call {inst.arg1}")
                if inst.result:
                    dst = alloc_reg(inst.result)
                    emit("MOV", [dst, "R0"], f"capture return value in {inst.result}")
            elif op == "RETURN":
                if inst.arg1 is not None:
                    if IMM_RE.match(inst.arg1):
                        emit("MOV", ["R0", f"#{inst.arg1}"], f"return {inst.arg1}")
                    elif inst.arg1 in reg_map:
                        emit("MOV", ["R0", reg_map[inst.arg1]], f"return {inst.arg1}")
                    else:
                        emit("LOAD", ["R0", inst.arg1], f"return {inst.arg1}")
                    used_regs.add("R0")
                emit("RET", [], "return to caller")
            else:
                target, a1, a2 = inst.result or "r", inst.arg1 or "0", inst.arg2 or "0"
                dst_reg = alloc_reg(target)
                existing_a1 = reg_map.get(a1)
                if IMM_RE.match(a1):
                    emit("MOV", [dst_reg, f"#{a1}"], f"load {a1}")
                elif existing_a1 and existing_a1 != dst_reg:
                    emit("MOV", [dst_reg, existing_a1], f"copy {a1}")
                elif not existing_a1:
                    emit("LOAD", [dst_reg, a1], f"load {a1}")

                if IMM_RE.match(a2):
                    rhs_op = f"#{a2}"
                elif a2 == a1:
                    rhs_op = dst_reg
                else:
                    existing_a2 = reg_map.get(a2)
                    if existing_a2 and existing_a2 != dst_reg:
                        rhs_op = existing_a2
                    else:
                        tmp_key = f"__rhs_{a2}_{line_no}"
                        tmp_reg = alloc_reg(tmp_key)
                        emit("LOAD", [tmp_reg, a2], f"load {a2}")
                        rhs_op = tmp_reg
                        reg_map.pop(tmp_key, None)

                if op in ARITH_OPCODES:
                    emit(ARITH_OPCODES[op], [dst_reg, rhs_op], inst.text)
                elif op in CMP_SET_OPCODES:
                    emit("CMP", [dst_reg, rhs_op], inst.text)
                    emit(CMP_SET_OPCODES[op], [dst_reg], f"store comparison in {target}")

                reg_map[target] = dst_reg
                if not TEMP_RE.match(target):
                    emit("STORE", [target, dst_reg], f"store {target}")

        if not out:
            emit("NOP", [], "empty program")

        regs_sorted = sorted(used_regs)
        header = [
            f"; Architecture: {self.architecture_name}",
            f"; Notice: {self.architecture_note}",
            f"; Registers Allocated: {', '.join(regs_sorted) if regs_sorted else 'None'}",
            "",
        ]
        return {
            "architectureName": self.architecture_name,
            "architectureNote": self.architecture_note,
            "isExecutableMachineCode": self.is_executable_machine_code,
            "registersUsed": regs_sorted,
            "instructions": out,
            "assemblyText": "\n".join(header) + "\n".join(i.text for i in out),
        }


DEFAULT_BACKEND = EduMCU16Backend()


def generate_target_code(
    instructions: List[TACInstruction], backend: TargetBackend = DEFAULT_BACKEND
) -> Dict[str, Any]:
    return backend.generate(instructions)
