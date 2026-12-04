import type { CompilerError, Token, TokenType } from '../../shared/compilerTypes.ts';

const KEYWORDS = new Set<string>([
  'int',
  'float',
  'char',
  'void',
  'if',
  'else',
  'while',
  'for',
  'return',
  'const',
]);

const TWO_CHAR_OPERATORS = new Set<string>([
  '==',
  '!=',
  '<=',
  '>=',
  '++',
  '--',
  '&&',
  '||',
]);

const SINGLE_CHAR_OPERATORS = new Set<string>([
  '+',
  '-',
  '*',
  '/',
  '%',
  '=',
  '<',
  '>',
  '!',
]);

const SYMBOLS = new Set<string>([';', ',', '(', ')', '{', '}', '[', ']']);

export interface LexerResult {
  tokens: Token[];
  errors: CompilerError[];
}

function isAlpha(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isAlphaNumeric(ch: string): boolean {
  return isAlpha(ch) || isDigit(ch);
}

/**
 * Custom Lexical Analyzer for Embedded C-subset.
 * Scans source text character by character, tracks exact line/column coordinates,
 * skips whitespace and C comments, and emits structured tokens or lexical diagnostics.
 */
export function tokenize(source: string): LexerResult {
  const tokens: Token[] = [];
  const errors: CompilerError[] = [];

  let i = 0;
  let line = 1;
  let column = 1;
  let tokenNumber = 1;

  const pushToken = (value: string, type: TokenType, tokLine: number, tokCol: number) => {
    tokens.push({
      number: tokenNumber++,
      value,
      type,
      line: tokLine,
      column: tokCol,
    });
  };

  while (i < source.length) {
    const ch = source[i];
    const next = i + 1 < source.length ? source[i + 1] : '';

    // Whitespace handling
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      column++;
      continue;
    }

    if (ch === '\n') {
      i++;
      line++;
      column = 1;
      continue;
    }

    // Single-line comment // ...
    if (ch === '/' && next === '/') {
      i += 2;
      column += 2;
      while (i < source.length && source[i] !== '\n') {
        i++;
        column++;
      }
      continue;
    }

    // Multi-line block comment /* ... */
    if (ch === '/' && next === '*') {
      const startLine = line;
      const startCol = column;
      i += 2;
      column += 2;
      let closed = false;

      while (i < source.length) {
        if (source[i] === '*' && i + 1 < source.length && source[i + 1] === '/') {
          i += 2;
          column += 2;
          closed = true;
          break;
        }
        if (source[i] === '\n') {
          line++;
          column = 1;
        } else {
          column++;
        }
        i++;
      }

      if (!closed) {
        errors.push({
          type: 'LexicalError',
          phase: 'lexical',
          description: 'Unterminated multi-line comment.',
          line: startLine,
          column: startCol,
          suggestion: 'Close the block comment with "*/" before the end of the file.',
        });
      }
      continue;
    }

    // Identifiers and Keywords
    if (isAlpha(ch)) {
      const startCol = column;
      const startIdx = i;
      while (i < source.length && isAlphaNumeric(source[i])) {
        i++;
        column++;
      }
      const lexeme = source.slice(startIdx, i);
      const type: TokenType = KEYWORDS.has(lexeme) ? 'KEYWORD' : 'IDENTIFIER';
      pushToken(lexeme, type, line, startCol);
      continue;
    }

    // Integer and Floating-Point Constants (and invalid digit-prefixed identifiers)
    if (isDigit(ch)) {
      const startCol = column;
      const startIdx = i;
      let dotCount = 0;

      while (i < source.length && (isDigit(source[i]) || source[i] === '.')) {
        if (source[i] === '.') {
          dotCount++;
        }
        i++;
        column++;
      }

      // Check for invalid identifier starting with digits (e.g., 123abc)
      if (i < source.length && isAlpha(source[i])) {
        while (i < source.length && isAlphaNumeric(source[i])) {
          i++;
          column++;
        }
        const badLexeme = source.slice(startIdx, i);
        errors.push({
          type: 'LexicalError',
          phase: 'lexical',
          description: `Invalid identifier "${badLexeme}": identifiers cannot begin with a digit.`,
          line,
          column: startCol,
          suggestion: `Rename "${badLexeme}" to start with a letter or underscore (e.g., "_${badLexeme}").`,
        });
        continue;
      }

      const lexeme = source.slice(startIdx, i);

      if (dotCount > 1 || lexeme.endsWith('.')) {
        errors.push({
          type: 'LexicalError',
          phase: 'lexical',
          description: `Malformed floating-point constant "${lexeme}".`,
          line,
          column: startCol,
          suggestion: 'Use a valid numeric literal with at most one decimal point and trailing digits (e.g., 3.14).',
        });
        continue;
      }

      pushToken(
        lexeme,
        dotCount === 1 ? 'FLOAT_CONSTANT' : 'INTEGER_CONSTANT',
        line,
        startCol,
      );
      continue;
    }

    // Character Constants ('a', '\n', etc.)
    if (ch === "'") {
      const startCol = column;
      const startIdx = i;
      i++;
      column++;

      if (i >= source.length || source[i] === '\n') {
        errors.push({
          type: 'LexicalError',
          phase: 'lexical',
          description: 'Unterminated character constant.',
          line,
          column: startCol,
          suggestion: "Close the character literal with a matching single quote (e.g., 'a').",
        });
        continue;
      }

      if (source[i] === "'") {
        i++;
        column++;
        errors.push({
          type: 'LexicalError',
          phase: 'lexical',
          description: 'Empty character constant "".',
          line,
          column: startCol,
          suggestion: "Provide a single character inside quotes (e.g., '0' or '\\0').",
        });
        continue;
      }

      // Handle escaped characters like '\n', '\t', '\\', '\''
      if (source[i] === '\\' && i + 1 < source.length && source[i + 1] !== '\n') {
        i += 2;
        column += 2;
      } else {
        i++;
        column++;
      }

      if (i < source.length && source[i] === "'") {
        i++;
        column++;
        const lexeme = source.slice(startIdx, i);
        pushToken(lexeme, 'CHAR_CONSTANT', line, startCol);
      } else {
        // Consume until next quote or newline to recover cleanly
        while (i < source.length && source[i] !== "'" && source[i] !== '\n') {
          i++;
          column++;
        }
        if (i < source.length && source[i] === "'") {
          i++;
          column++;
        }
        errors.push({
          type: 'LexicalError',
          phase: 'lexical',
          description: `Unterminated or multi-character literal "${source.slice(startIdx, i)}".`,
          line,
          column: startCol,
          suggestion: "Character constants must contain a single character enclosed in single quotes (e.g., 'x').",
        });
      }
      continue;
    }

    // Two-character operators
    const twoChar = ch + next;
    if (next && TWO_CHAR_OPERATORS.has(twoChar)) {
      pushToken(twoChar, 'OPERATOR', line, column);
      i += 2;
      column += 2;
      continue;
    }

    // Single-character operators
    if (SINGLE_CHAR_OPERATORS.has(ch)) {
      pushToken(ch, 'OPERATOR', line, column);
      i++;
      column++;
      continue;
    }

    // Punctuation symbols
    if (SYMBOLS.has(ch)) {
      pushToken(ch, 'SYMBOL', line, column);
      i++;
      column++;
      continue;
    }

    // Invalid / unsupported character
    errors.push({
      type: 'LexicalError',
      phase: 'lexical',
      description: `Invalid or unrecognized character "${ch}".`,
      line,
      column,
      suggestion: `Remove "${ch}" or replace it with a valid Embedded C operator, symbol, or identifier.`,
    });
    i++;
    column++;
  }

  return { tokens, errors };
}
