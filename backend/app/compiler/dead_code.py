"""Dead-Code Elimination Engine with CFG Reachability and Backward Liveness Analysis."""

from __future__ import annotations

import re
from copy import deepcopy
from typing import Any, Dict, List, Optional, Set

from .ast_nodes import DeadCodeItem, DeclaredVariable, TACInstruction

IDENT_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")
TEMP_RE = re.compile(r"^t\d+$")
ESSENTIAL_OPS = {
    "LABEL",
    "GOTO",
    "IF_FALSE",
    "IF_TRUE",
    "RETURN",
    "PARAM",
    "CALL",
    "FUNC_BEGIN",
    "FUNC_END",
    "ARRAY_STORE",
}


def _is_ident(val: Optional[str]) -> bool:
    return bool(val is not None and IDENT_RE.match(val))


def _get_uses(inst: TACInstruction) -> Set[str]:
    uses: Set[str] = set()
    if inst.op in ("ASSIGN", "NEG", "NOT", "IF_FALSE", "IF_TRUE", "RETURN", "PARAM"):
        if _is_ident(inst.arg1):
            uses.add(inst.arg1 or "")
    elif inst.op == "ARRAY_LOAD":
        if _is_ident(inst.arg1):
            uses.add(inst.arg1 or "")
        if _is_ident(inst.arg2):
            uses.add(inst.arg2 or "")
    elif inst.op == "ARRAY_STORE":
        for v in (inst.result, inst.arg1, inst.arg2):
            if _is_ident(v):
                uses.add(v or "")
    elif inst.op not in ("CALL", "LABEL", "GOTO", "FUNC_BEGIN", "FUNC_END", "DECL"):
        if _is_ident(inst.arg1):
            uses.add(inst.arg1 or "")
        if _is_ident(inst.arg2):
            uses.add(inst.arg2 or "")
    return uses


def _get_def(inst: TACInstruction) -> Optional[str]:
    if inst.op in ESSENTIAL_OPS or inst.op == "DECL":
        return None
    return inst.result if _is_ident(inst.result) else None


def _has_side_effect(inst: TACInstruction) -> bool:
    return inst.hasSideEffect or inst.op in ESSENTIAL_OPS


def run_dead_code_elimination(
    input_instructions: List[TACInstruction],
    declared_variables: Optional[List[DeclaredVariable]] = None,
) -> Dict[str, Any]:
    declared = declared_variables or []
    original = deepcopy(input_instructions)
    dead_items: List[DeadCodeItem] = []

    # Phase 1: Unreachable code elimination after RETURN / GOTO
    reachable: List[TACInstruction] = []
    unreachable = False
    for inst in original:
        if inst.op in ("LABEL", "FUNC_BEGIN", "FUNC_END"):
            unreachable = False
            reachable.append(inst)
            continue
        if unreachable:
            dead_items.append(
                DeadCodeItem(
                    instructionId=inst.id,
                    text=inst.text,
                    sourceLine=inst.sourceLine,
                    reason="Unreachable statement following unconditional control transfer (return/goto).",
                    category="unreachable",
                )
            )
            continue
        reachable.append(inst)
        if inst.op in ("RETURN", "GOTO"):
            unreachable = True

    has_return = any(i.op == "RETURN" for i in reachable)

    # Phase 2: Iterative Backward Data-Flow Liveness Analysis
    working = deepcopy(reachable)
    eliminated_in_pass = True
    passes = 0
    while eliminated_in_pass and passes < 15:
        eliminated_in_pass = False
        passes += 1
        n = len(working)
        if n == 0:
            break

        label_idx = {inst.label: idx for idx, inst in enumerate(working) if inst.op == "LABEL" and inst.label}
        succ: List[List[int]] = [[] for _ in range(n)]
        for i, inst in enumerate(working):
            if inst.op in ("RETURN", "FUNC_END"):
                succ[i] = []
            elif inst.op == "GOTO":
                if inst.label in label_idx:
                    succ[i].append(label_idx[inst.label])
            elif inst.op in ("IF_FALSE", "IF_TRUE"):
                if i + 1 < n:
                    succ[i].append(i + 1)
                if inst.label in label_idx:
                    succ[i].append(label_idx[inst.label])
            else:
                if i + 1 < n:
                    succ[i].append(i + 1)

        live_in: List[Set[str]] = [set() for _ in range(n)]
        live_out: List[Set[str]] = [set() for _ in range(n)]

        exit_live: Set[str] = set()
        if not has_return:
            for inst in working:
                d = _get_def(inst)
                if d and not TEMP_RE.match(d):
                    exit_live.add(d)

        df_changed = True
        df_iter = 0
        while df_changed and df_iter < 100:
            df_changed = False
            df_iter += 1
            for i in range(n - 1, -1, -1):
                new_out: Set[str] = set()
                if not succ[i] and not has_return:
                    new_out.update(exit_live)
                else:
                    for s in succ[i]:
                        new_out.update(live_in[s])

                uses = _get_uses(working[i])
                defn = _get_def(working[i])
                new_in = set(uses) | ({v for v in new_out if v != defn})

                if new_out != live_out[i] or new_in != live_in[i]:
                    live_out[i] = new_out
                    live_in[i] = new_in
                    df_changed = True

        kept: List[TACInstruction] = []
        for i, inst in enumerate(working):
            defn = _get_def(inst)
            if not _has_side_effect(inst) and defn and defn not in live_out[i]:
                dead_items.append(
                    DeadCodeItem(
                        instructionId=inst.id,
                        text=inst.text,
                        sourceLine=inst.sourceLine,
                        reason=f'Assigned value of "{defn}" is never read along any reachable path.',
                        category="dead_assignment",
                    )
                )
                eliminated_in_pass = True
                continue
            kept.append(inst)
        working = kept

    # Phase 3: Remove unreferenced labels
    referenced_labels = {
        inst.label for inst in working if inst.op in ("GOTO", "IF_FALSE", "IF_TRUE") and inst.label
    }
    final_live: List[TACInstruction] = []
    for inst in working:
        if inst.op == "LABEL" and inst.label and inst.label not in referenced_labels:
            dead_items.append(
                DeadCodeItem(
                    instructionId=inst.id,
                    text=inst.text,
                    sourceLine=inst.sourceLine,
                    reason=f'Label "{inst.label}" is never targeted by any jump.',
                    category="unreachable",
                )
            )
            continue
        final_live.append(inst)

    for idx, inst in enumerate(final_live):
        inst.id = idx + 1

    # Phase 4: Identify unused declared variables
    live_refs: Set[str] = set()
    for inst in final_live:
        d = _get_def(inst)
        if d:
            live_refs.add(d)
        live_refs.update(_get_uses(inst))
        if inst.op == "ARRAY_STORE" and inst.result:
            live_refs.add(inst.result)

    unused_vars: List[str] = []
    used_decls: List[DeclaredVariable] = []
    for decl in declared:
        if decl.name not in live_refs:
            unused_vars.append(decl.name)
            prefix = "const " if decl.isConst else ""
            dead_items.append(
                DeadCodeItem(
                    instructionId=0,
                    text=f"{prefix}{decl.dataType} {decl.name};",
                    sourceLine=decl.line,
                    reason=f'Declared variable "{decl.name}" is never used in any live computation.',
                    category="unused_declaration",
                )
            )
        else:
            used_decls.append(decl)

    preview_lines: List[str] = []
    grouped: Dict[str, List[str]] = {}
    for d in used_decls:
        key = f"{'const ' if d.isConst else ''}{d.dataType}"
        grouped.setdefault(key, []).append(f"{d.name}[{d.arraySize}]" if d.arraySize is not None else d.name)
    for type_key, names in grouped.items():
        preview_lines.append(f"{type_key} {', '.join(names)};")
    if preview_lines and final_live:
        preview_lines.append("")
    for inst in final_live:
        preview_lines.append(inst.text if inst.op in ("LABEL", "FUNC_BEGIN", "FUNC_END") else f"{inst.text};")

    return {
        "originalInstructions": original,
        "liveInstructions": final_live,
        "deadInstructions": dead_items,
        "unusedVariables": unused_vars,
        "eliminatedCount": len(original) - len(final_live),
        "instructionsBefore": len(original),
        "instructionsAfter": len(final_live),
        "optimizedSourcePreview": "\n".join(preview_lines),
    }
