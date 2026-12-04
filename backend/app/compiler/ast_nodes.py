"""AST node definitions and compiler data structures for the EmbedCC Mini Compiler."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class Token:
    number: int
    value: str
    type: str
    line: int
    column: int

    def to_dict(self) -> Dict[str, Any]:
        return {
            "number": self.number,
            "value": self.value,
            "type": self.type,
            "line": self.line,
            "column": self.column,
        }


@dataclass
class CompilerError:
    type: str  # LexicalError | SyntaxError | SemanticError | SystemError
    phase: str  # lexical | syntax | semantic | system
    description: str
    line: int
    column: int
    suggestion: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": self.type,
            "phase": self.phase,
            "description": self.description,
            "line": self.line,
            "column": self.column,
            "suggestion": self.suggestion,
        }


@dataclass
class ASTNode:
    type: str
    line: int = 1
    column: int = 1
    name: Optional[str] = None
    dataType: Optional[str] = None
    isConst: Optional[bool] = None
    operator: Optional[str] = None
    value: Optional[Any] = None
    literalType: Optional[str] = None
    prefix: Optional[bool] = None
    body: Optional[List["ASTNode"]] = None
    declarations: Optional[List["ASTNode"]] = None
    params: Optional[List[Dict[str, Any]]] = None
    init: Optional["ASTNode"] = None
    test: Optional["ASTNode"] = None
    condition: Optional["ASTNode"] = None
    update: Optional["ASTNode"] = None
    consequent: Optional["ASTNode"] = None
    alternate: Optional["ASTNode"] = None
    left: Optional["ASTNode"] = None
    right: Optional["ASTNode"] = None
    operand: Optional["ASTNode"] = None
    argument: Optional["ASTNode"] = None
    expression: Optional["ASTNode"] = None
    callee: Optional[str] = None
    arguments: Optional[List["ASTNode"]] = None
    index: Optional["ASTNode"] = None
    arraySize: Optional[int] = None

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "type": self.type,
            "line": self.line,
            "column": self.column,
        }
        simple_fields = (
            "name",
            "dataType",
            "isConst",
            "operator",
            "value",
            "literalType",
            "prefix",
            "params",
            "callee",
            "arraySize",
        )
        for key in simple_fields:
            val = getattr(self, key)
            if val is not None:
                out[key] = val

        single_child_fields = (
            "init",
            "test",
            "condition",
            "update",
            "consequent",
            "alternate",
            "left",
            "right",
            "operand",
            "argument",
            "expression",
            "index",
        )
        for key in single_child_fields:
            child = getattr(self, key)
            if child is not None:
                out[key] = child.to_dict()

        list_child_fields = ("body", "declarations", "arguments")
        for key in list_child_fields:
            children = getattr(self, key)
            if children is not None:
                out[key] = [c.to_dict() for c in children]

        return out


@dataclass
class TACInstruction:
    id: int
    op: str
    text: str
    result: Optional[str] = None
    arg1: Optional[str] = None
    arg2: Optional[str] = None
    label: Optional[str] = None
    dataType: Optional[str] = None
    sourceLine: Optional[int] = None
    hasSideEffect: bool = False

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "id": self.id,
            "op": self.op,
            "text": self.text,
            "hasSideEffect": self.hasSideEffect,
        }
        if self.result is not None:
            out["result"] = self.result
        if self.arg1 is not None:
            out["arg1"] = self.arg1
        if self.arg2 is not None:
            out["arg2"] = self.arg2
        if self.label is not None:
            out["label"] = self.label
        if self.dataType is not None:
            out["dataType"] = self.dataType
        if self.sourceLine is not None:
            out["sourceLine"] = self.sourceLine
        return out


@dataclass
class DeclaredVariable:
    name: str
    dataType: str
    isConst: bool = False
    arraySize: Optional[int] = None
    line: int = 1


@dataclass
class PeepholeTransformation:
    ruleId: str
    ruleName: str
    lineIndex: int
    originalInstructions: List[str] = field(default_factory=list)
    optimizedInstruction: Optional[str] = None
    reason: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "ruleId": self.ruleId,
            "ruleName": self.ruleName,
            "lineIndex": self.lineIndex,
            "originalInstructions": self.originalInstructions,
            "optimizedInstruction": self.optimizedInstruction,
            "reason": self.reason,
        }


@dataclass
class DeadCodeItem:
    instructionId: int
    text: str
    reason: str
    category: str  # unreachable | dead_assignment | unused_declaration
    sourceLine: Optional[int] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "instructionId": self.instructionId,
            "text": self.text,
            "sourceLine": self.sourceLine,
            "reason": self.reason,
            "category": self.category,
        }


@dataclass
class TargetInstruction:
    lineNumber: int
    opcode: str
    operands: List[str]
    text: str
    label: Optional[str] = None
    comment: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "lineNumber": self.lineNumber,
            "label": self.label,
            "opcode": self.opcode,
            "operands": self.operands,
            "comment": self.comment,
            "text": self.text,
        }
