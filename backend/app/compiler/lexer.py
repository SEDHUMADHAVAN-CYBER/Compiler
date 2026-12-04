"""Custom Lexical Analyzer for Embedded C-subset programming."""

from __future__ import annotations

from typing import List, Tuple

from .ast_nodes import CompilerError, Token

KEYWORDS = {
    "int",
    "float",
    "char",
    "void",
    "if",
    "else",
    "while",
    "for",
    "return",
    "const",
}

TWO_CHAR_OPERATORS = {"==", "!=", "<=", ">=", "++", "--", "&&", "||"}
SINGLE_CHAR_OPERATORS = {"+", "-", "*", "/", "%", "=", "<", ">", "!"}
SYMBOLS = {";", ",", "(", ")", "{", "}", "[", "]"}


def _is_alpha(ch: str) -> bool:
    return ("a" <= ch <= "z") or ("A" <= ch <= "Z") or ch == "_"


def _is_digit(ch: str) -> bool:
    return "0" <= ch <= "9"


def _is_alnum(ch: str) -> bool:
    return _is_alpha(ch) or _is_digit(ch)


def tokenize(source: str) -> Tuple[List[Token], List[CompilerError]]:
    """Scan Embedded C-subset source code into structured tokens and lexical diagnostics."""
    tokens: List[Token] = []
    errors: List[CompilerError] = []

    i = 0
    n = len(source)
    line = 1
    col = 1
    token_num = 1

    def push_token(val: str, tok_type: str, tok_line: int, tok_col: int) -> None:
        nonlocal token_num
        tokens.append(Token(token_num, val, tok_type, tok_line, tok_col))
        token_num += 1

    while i < n:
        ch = source[i]
        nxt = source[i + 1] if i + 1 < n else ""

        if ch in (" ", "\t", "\r"):
            i += 1
            col += 1
            continue

        if ch == "\n":
            i += 1
            line += 1
            col = 1
            continue

        # Single-line comment
        if ch == "/" and nxt == "/":
            i += 2
            col += 2
            while i < n and source[i] != "\n":
                i += 1
                col += 1
            continue

        # Multi-line block comment
        if ch == "/" and nxt == "*":
            start_line, start_col = line, col
            i += 2
            col += 2
            closed = False
            while i < n:
                if source[i] == "*" and i + 1 < n and source[i + 1] == "/":
                    i += 2
                    col += 2
                    closed = True
                    break
                if source[i] == "\n":
                    line += 1
                    col = 1
                else:
                    col += 1
                i += 1
            if not closed:
                errors.append(
                    CompilerError(
                        type="LexicalError",
                        phase="lexical",
                        description="Unterminated multi-line comment.",
                        line=start_line,
                        column=start_col,
                        suggestion='Close the block comment with "*/" before the end of the file.',
                    )
                )
            continue

        # Identifiers and Keywords
        if _is_alpha(ch):
            start_col = col
            start_idx = i
            while i < n and _is_alnum(source[i]):
                i += 1
                col += 1
            lexeme = source[start_idx:i]
            tok_type = "KEYWORD" if lexeme in KEYWORDS else "IDENTIFIER"
            push_token(lexeme, tok_type, line, start_col)
            continue

        # Numeric Constants & Invalid Digit-Prefixed Identifiers
        if _is_digit(ch):
            start_col = col
            start_idx = i
            dot_count = 0
            while i < n and (_is_digit(source[i]) or source[i] == "."):
                if source[i] == ".":
                    dot_count += 1
                i += 1
                col += 1

            if i < n and _is_alpha(source[i]):
                while i < n and _is_alnum(source[i]):
                    i += 1
                    col += 1
                bad = source[start_idx:i]
                errors.append(
                    CompilerError(
                        type="LexicalError",
                        phase="lexical",
                        description=f'Invalid identifier "{bad}": identifiers cannot begin with a digit.',
                        line=line,
                        column=start_col,
                        suggestion=f'Rename "{bad}" to begin with a letter or underscore (e.g., "_{bad}").',
                    )
                )
                continue

            lexeme = source[start_idx:i]
            if dot_count > 1 or lexeme.endswith("."):
                errors.append(
                    CompilerError(
                        type="LexicalError",
                        phase="lexical",
                        description=f'Malformed floating-point constant "{lexeme}".',
                        line=line,
                        column=start_col,
                        suggestion="Use a valid numeric literal with at most one decimal point (e.g., 3.14).",
                    )
                )
                continue

            push_token(
                lexeme,
                "FLOAT_CONSTANT" if dot_count == 1 else "INTEGER_CONSTANT",
                line,
                start_col,
            )
            continue

        # Character Constants
        if ch == "'":
            start_col = col
            start_idx = i
            i += 1
            col += 1

            if i >= n or source[i] == "\n":
                errors.append(
                    CompilerError(
                        type="LexicalError",
                        phase="lexical",
                        description="Unterminated character constant.",
                        line=line,
                        column=start_col,
                        suggestion="Close the character literal with a matching single quote (e.g., 'a').",
                    )
                )
                continue

            if source[i] == "'":
                i += 1
                col += 1
                errors.append(
                    CompilerError(
                        type="LexicalError",
                        phase="lexical",
                        description="Empty character constant.",
                        line=line,
                        column=start_col,
                        suggestion="Provide a single character inside quotes (e.g., '0').",
                    )
                )
                continue

            if source[i] == "\\" and i + 1 < n and source[i + 1] != "\n":
                i += 2
                col += 2
            else:
                i += 1
                col += 1

            if i < n and source[i] == "'":
                i += 1
                col += 1
                push_token(source[start_idx:i], "CHAR_CONSTANT", line, start_col)
            else:
                while i < n and source[i] not in ("'", "\n"):
                    i += 1
                    col += 1
                if i < n and source[i] == "'":
                    i += 1
                    col += 1
                errors.append(
                    CompilerError(
                        type="LexicalError",
                        phase="lexical",
                        description=f'Unterminated or multi-character literal "{source[start_idx:i]}".',
                        line=line,
                        column=start_col,
                        suggestion="Character constants must contain a single character enclosed in single quotes.",
                    )
                )
            continue

        # Operators & Symbols
        two_char = ch + nxt
        if nxt and two_char in TWO_CHAR_OPERATORS:
            push_token(two_char, "OPERATOR", line, col)
            i += 2
            col += 2
            continue

        if ch in SINGLE_CHAR_OPERATORS:
            push_token(ch, "OPERATOR", line, col)
            i += 1
            col += 1
            continue

        if ch in SYMBOLS:
            push_token(ch, "SYMBOL", line, col)
            i += 1
            col += 1
            continue

        # Invalid character
        errors.append(
            CompilerError(
                type="LexicalError",
                phase="lexical",
                description=f'Invalid or unrecognized character "{ch}".',
                line=line,
                column=col,
                suggestion=f'Remove "{ch}" or replace it with a valid Embedded C operator, symbol, or identifier.',
            )
        )
        i += 1
        col += 1

    return tokens, errors
