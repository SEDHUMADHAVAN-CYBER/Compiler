"""Peephole Optimization Engine (Rules 1-7) with semantics-preserving safety guards."""

from __future__ import annotations

import math
import re
from copy import deepcopy
from typing import Any, Dict, List, Optional, Tuple

from .ast_nodes import PeepholeTransformation, TACInstruction
from .intermediate import format_tac_instruction

INT32_MIN = -2147483648
INT32_MAX = 2147483647
NUM_RE = re.compile(r"^-?\d+(\.\d+)?$")
TEMP_RE = re.compile(r"^t\d+$")
BINARY_PURE_OPS = {"ADD", "SUB", "MUL", "DIV", "MOD", "EQ", "NEQ", "LT", "GT", "LTE", "GTE", "AND", "OR"}


def _is_num(val: Optional[str]) -> bool:
    return bool(val is not None and NUM_RE.match(val))


def _is_temp(val: Optional[str]) -> bool:
    return bool(val is not None and TEMP_RE.match(val))


def _count_temp_reads(insts: List[TACInstruction], name: str) -> int:
    return sum((1 if i.arg1 == name else 0) + (1 if i.arg2 == name else 0) for i in insts)


def _make_inst(
    inst_id: int,
    op: str,
    result: Optional[str] = None,
    arg1: Optional[str] = None,
    arg2: Optional[str] = None,
    label: Optional[str] = None,
    source_line: Optional[int] = None,
    has_side_effect: bool = False,
) -> TACInstruction:
    return TACInstruction(
        id=inst_id,
        op=op,
        text=format_tac_instruction(op, result, arg1, arg2, label),
        result=result,
        arg1=arg1,
        arg2=arg2,
        label=label,
        sourceLine=source_line,
        hasSideEffect=has_side_effect,
    )


def _fold_binary(op: str, a_str: str, b_str: str) -> Tuple[bool, str]:
    is_float = "." in a_str or "." in b_str
    a, b = float(a_str), float(b_str)
    if not (math.isfinite(a) and math.isfinite(b)):
        return False, ""

    if op == "ADD":
        res = a + b
    elif op == "SUB":
        res = a - b
    elif op == "MUL":
        res = a * b
    elif op == "DIV":
        if b == 0:
            return False, ""
        res = (a / b) if is_float else math.trunc(a / b)
    elif op == "MOD":
        if b == 0 or is_float:
            return False, ""
        res = int(a) % int(b)
    elif op == "EQ":
        return True, "1" if a == b else "0"
    elif op == "NEQ":
        return True, "1" if a != b else "0"
    elif op == "LT":
        return True, "1" if a < b else "0"
    elif op == "GT":
        return True, "1" if a > b else "0"
    elif op == "LTE":
        return True, "1" if a <= b else "0"
    elif op == "GTE":
        return True, "1" if a >= b else "0"
    elif op == "AND":
        return True, "1" if (a != 0 and b != 0) else "0"
    elif op == "OR":
        return True, "1" if (a != 0 or b != 0) else "0"
    else:
        return False, ""

    if not math.isfinite(res):
        return False, ""
    if not is_float and (res < INT32_MIN or res > INT32_MAX):
        return False, ""
    return True, (f"{res:.10g}" if is_float else str(int(math.trunc(res))))


def run_peephole_optimization(original_instructions: List[TACInstruction]) -> Dict[str, Any]:
    original_copy = deepcopy(original_instructions)
    current = deepcopy(original_instructions)
    transformations: List[PeepholeTransformation] = []
    rules_summary: Dict[str, int] = {}

    def record(rule_id: str, rule_name: str, idx: int, origs: List[str], opt: Optional[str], reason: str) -> None:
        transformations.append(PeepholeTransformation(rule_id, rule_name, idx, origs, opt, reason))
        rules_summary[rule_name] = rules_summary.get(rule_name, 0) + 1

    changed = True
    iteration = 0
    while changed and iteration < 12:
        changed = False
        iteration += 1
        next_list: List[TACInstruction] = []
        i = 0
        while i < len(current):
            inst = current[i]
            nxt = current[i + 1] if i + 1 < len(current) else None

            # Rule 1a: Self-assignment (a = a)
            if inst.op == "ASSIGN" and inst.result and inst.result == inst.arg1:
                record("Rule 1", "Redundant Assignment Removal", i + 1, [inst.text], None, f'Removed self-assignment "{inst.text}".')
                changed = True
                i += 1
                continue

            # Rule 1b: Mirror assignment (a = b; b = a -> a = b)
            if (
                inst.op == "ASSIGN"
                and nxt
                and nxt.op == "ASSIGN"
                and inst.result
                and inst.arg1
                and not _is_num(inst.arg1)
                and nxt.result == inst.arg1
                and nxt.arg1 == inst.result
            ):
                next_list.append(inst)
                record(
                    "Rule 1",
                    "Redundant Assignment Removal",
                    i + 1,
                    [inst.text, nxt.text],
                    inst.text,
                    f'Data-flow window confirms "{nxt.result}" already equals "{inst.result}".',
                )
                changed = True
                i += 2
                continue

            # Rule 2: Constant Folding
            if inst.op in BINARY_PURE_OPS and inst.result and _is_num(inst.arg1) and _is_num(inst.arg2):
                ok, folded_val = _fold_binary(inst.op, inst.arg1 or "0", inst.arg2 or "0")
                if ok:
                    rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1=folded_val, source_line=inst.sourceLine)
                    record("Rule 2", "Constant Folding", i + 1, [inst.text], rep.text, f"Folded constant expression to {folded_val}.")
                    next_list.append(rep)
                    changed = True
                    i += 1
                    continue

            if inst.op in ("NEG", "NOT") and inst.result and _is_num(inst.arg1):
                num = float(inst.arg1 or "0")
                val = str(int(-num) if num.is_integer() else -num) if inst.op == "NEG" else ("1" if num == 0 else "0")
                rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1=val, source_line=inst.sourceLine)
                record("Rule 2", "Constant Folding", i + 1, [inst.text], rep.text, f"Folded unary constant to {val}.")
                next_list.append(rep)
                changed = True
                i += 1
                continue

            # Rule 3 & Rule 6: Algebraic Simplification (+0, -0, x - x)
            if inst.op == "ADD" and inst.result and (inst.arg2 == "0" or inst.arg1 == "0"):
                kept = inst.arg1 if inst.arg2 == "0" else inst.arg2
                rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1=kept, source_line=inst.sourceLine)
                is_temp_op = _is_temp(inst.result) and _is_temp(kept)
                record(
                    "Rule 6" if is_temp_op else "Rule 3",
                    "Redundant Operation Removal" if is_temp_op else "Algebraic Simplification",
                    i + 1,
                    [inst.text],
                    rep.text,
                    f'Adding 0 to "{kept}" is an additive identity.',
                )
                next_list.append(rep)
                changed = True
                i += 1
                continue

            if inst.op == "SUB" and inst.result and inst.arg2 == "0":
                rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1=inst.arg1, source_line=inst.sourceLine)
                is_temp_op = _is_temp(inst.result) and _is_temp(inst.arg1)
                record(
                    "Rule 6" if is_temp_op else "Rule 3",
                    "Redundant Operation Removal" if is_temp_op else "Algebraic Simplification",
                    i + 1,
                    [inst.text],
                    rep.text,
                    f'Subtracting 0 from "{inst.arg1}" preserves its value.',
                )
                next_list.append(rep)
                changed = True
                i += 1
                continue

            if inst.op == "SUB" and inst.result and inst.arg1 and inst.arg1 == inst.arg2:
                rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1="0", source_line=inst.sourceLine)
                record("Rule 3", "Algebraic Simplification", i + 1, [inst.text], rep.text, f'"{inst.arg1} - {inst.arg1}" always equals 0.')
                next_list.append(rep)
                changed = True
                i += 1
                continue

            # Rule 4: Multiplication Simplification (*1, *0)
            if inst.op == "MUL" and inst.result and (inst.arg2 == "1" or inst.arg1 == "1"):
                kept = inst.arg1 if inst.arg2 == "1" else inst.arg2
                rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1=kept, source_line=inst.sourceLine)
                record("Rule 4", "Multiplication Simplification", i + 1, [inst.text], rep.text, f'Multiplying "{kept}" by 1 is an identity.')
                next_list.append(rep)
                changed = True
                i += 1
                continue

            if inst.op == "MUL" and inst.result and (inst.arg2 == "0" or inst.arg1 == "0"):
                rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1="0", source_line=inst.sourceLine)
                record("Rule 4", "Multiplication Simplification", i + 1, [inst.text], rep.text, "Multiplying by 0 yields constant 0.")
                next_list.append(rep)
                changed = True
                i += 1
                continue

            # Rule 5: Division Simplification (/1)
            if inst.op == "DIV" and inst.result and inst.arg2 == "1":
                rep = _make_inst(inst.id, "ASSIGN", result=inst.result, arg1=inst.arg1, source_line=inst.sourceLine)
                record("Rule 5", "Division Simplification", i + 1, [inst.text], rep.text, f'Dividing "{inst.arg1}" by 1 is an identity.')
                next_list.append(rep)
                changed = True
                i += 1
                continue

            # Rule 7: Strength Reduction (a * 2 -> a + a)
            if inst.op == "MUL" and inst.result and (
                (inst.arg2 == "2" and not _is_num(inst.arg1)) or (inst.arg1 == "2" and not _is_num(inst.arg2))
            ):
                opnd = inst.arg1 if inst.arg2 == "2" else inst.arg2
                rep = _make_inst(inst.id, "ADD", result=inst.result, arg1=opnd, arg2=opnd, source_line=inst.sourceLine)
                record("Rule 7", "Strength Reduction", i + 1, [inst.text], rep.text, f'Replaced "{opnd} * 2" with "{opnd} + {opnd}".')
                next_list.append(rep)
                changed = True
                i += 1
                continue

            # Rule 6b: Single-use temporary copy collapse
            if (
                nxt
                and nxt.op == "ASSIGN"
                and inst.result
                and _is_temp(inst.result)
                and nxt.arg1 == inst.result
                and not inst.hasSideEffect
                and (inst.op in BINARY_PURE_OPS or inst.op in ("ASSIGN", "NEG", "NOT"))
                and _count_temp_reads(current, inst.result) == 1
            ):
                rep = _make_inst(
                    nxt.id,
                    inst.op,
                    result=nxt.result,
                    arg1=inst.arg1,
                    arg2=inst.arg2,
                    label=inst.label,
                    source_line=nxt.sourceLine or inst.sourceLine,
                )
                record("Rule 6", "Redundant Operation Removal", i + 1, [inst.text, nxt.text], rep.text, f'Collapsed single-use temporary "{inst.result}" into "{nxt.result}".')
                next_list.append(rep)
                changed = True
                i += 2
                continue

            # Rule 6c: Redundant temporary before return
            if (
                inst.op == "ASSIGN"
                and nxt
                and nxt.op == "RETURN"
                and inst.result
                and _is_temp(inst.result)
                and nxt.arg1 == inst.result
                and _count_temp_reads(current, inst.result) == 1
            ):
                rep = _make_inst(nxt.id, "RETURN", arg1=inst.arg1, source_line=nxt.sourceLine or inst.sourceLine, has_side_effect=True)
                record("Rule 6", "Redundant Operation Removal", i + 1, [inst.text, nxt.text], rep.text, f'Eliminated redundant temporary "{inst.result}" before return.')
                next_list.append(rep)
                changed = True
                i += 2
                continue

            next_list.append(inst)
            i += 1

        for idx, item in enumerate(next_list):
            item.id = idx + 1
        current = next_list

    return {
        "originalInstructions": original_copy,
        "optimizedInstructions": current,
        "transformations": transformations,
        "instructionsBefore": len(original_copy),
        "instructionsAfter": len(current),
        "rulesSummary": rules_summary,
    }
