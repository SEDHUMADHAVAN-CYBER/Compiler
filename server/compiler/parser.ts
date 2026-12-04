import type { ASTNode, CompilerError, Token } from '../../shared/compilerTypes.ts';

const TYPE_KEYWORDS = new Set(['int', 'float', 'char', 'void']);

export interface ParseResult {
  ast: ASTNode | null;
  errors: CompilerError[];
}

/**
 * Recursive Descent Parser for Embedded C-subset.
 * Validates declarations, functions, assignments, arithmetic & boolean expressions,
 * conditionals (if/else), loops (while/for), and return statements,
 * building a structured Abstract Syntax Tree (AST).
 */
export function parse(tokens: Token[]): ParseResult {
  const errors: CompilerError[] = [];
  let pos = 0;

  const peek = (offset = 0): Token | null => {
    const idx = pos + offset;
    return idx >= 0 && idx < tokens.length ? tokens[idx] : null;
  };

  const previous = (): Token | null => (pos > 0 ? tokens[pos - 1] : null);

  const isAtEnd = (): boolean => pos >= tokens.length;

  const advance = (): Token | null => {
    if (!isAtEnd()) {
      return tokens[pos++];
    }
    return null;
  };

  const checkValue = (val: string): boolean => {
    const tok = peek();
    return tok !== null && tok.value === val;
  };

  const checkType = (type: Token['type']): boolean => {
    const tok = peek();
    return tok !== null && tok.type === type;
  };

  const matchValues = (...vals: string[]): Token | null => {
    const tok = peek();
    if (tok && vals.includes(tok.value)) {
      pos++;
      return tok;
    }
    return null;
  };

  const addError = (
    description: string,
    suggestion: string,
    token?: Token | null,
  ) => {
    const ref = token ?? peek() ?? previous();
    errors.push({
      type: 'SyntaxError',
      phase: 'syntax',
      description,
      line: ref ? ref.line : 1,
      column: ref ? ref.column : 1,
      suggestion,
    });
  };

  const expectValue = (
    val: string,
    description: string,
    suggestion: string,
  ): Token | null => {
    if (checkValue(val)) {
      return advance();
    }
    const prev = previous();
    const cur = peek();
    // Point missing semicolons to the end of the previous token for clarity
    if (val === ';' && prev) {
      errors.push({
        type: 'SyntaxError',
        phase: 'syntax',
        description,
        line: prev.line,
        column: prev.column + prev.value.length,
        suggestion,
      });
      return null;
    }
    addError(description, suggestion, cur ?? prev);
    return null;
  };

  const synchronize = () => {
    while (!isAtEnd()) {
      const prev = previous();
      if (prev && prev.value === ';') return;
      const cur = peek();
      if (!cur) return;
      if (
        cur.value === '}' ||
        cur.value === 'if' ||
        cur.value === 'while' ||
        cur.value === 'for' ||
        cur.value === 'return' ||
        cur.value === 'const' ||
        TYPE_KEYWORDS.has(cur.value)
      ) {
        return;
      }
      advance();
    }
  };

  const isTypeStart = (): boolean => {
    const tok = peek();
    if (!tok) return false;
    return tok.value === 'const' || TYPE_KEYWORDS.has(tok.value);
  };

  function parseProgram(): ASTNode {
    const body: ASTNode[] = [];
    while (!isAtEnd()) {
      const cur = peek();
      if (cur && cur.value === '}') {
        addError(
          'Unexpected closing brace "}" with no matching opening brace "{".',
          'Remove the extra "}" or add the missing opening "{" earlier in the program.',
          cur,
        );
        advance();
        continue;
      }

      const stmt = parseTopLevelItem();
      if (stmt) {
        body.push(stmt);
      } else {
        // Guarantee forward progress on malformed input
        if (!isAtEnd()) advance();
      }
    }

    return {
      type: 'Program',
      line: 1,
      column: 1,
      body,
    };
  }

  function parseTopLevelItem(): ASTNode | null {
    // Detect function definition: type identifier '(' ...
    if (
      peek() &&
      TYPE_KEYWORDS.has(peek()!.value) &&
      peek(1)?.type === 'IDENTIFIER' &&
      peek(2)?.value === '('
    ) {
      return parseFunctionDeclaration();
    }
    return parseStatement();
  }

  function parseFunctionDeclaration(): ASTNode | null {
    const typeTok = advance()!;
    const nameTok = advance()!;
    expectValue('(', 'Expected "(" after function name.', 'Add parameter list parentheses, e.g. "()".');

    const params: Array<{ name: string; dataType: string; line: number; column: number }> = [];

    if (!checkValue(')') && !isAtEnd()) {
      if (checkValue('void') && peek(1)?.value === ')') {
        advance();
      } else {
        do {
          const pType = peek();
          if (!pType || !TYPE_KEYWORDS.has(pType.value)) {
            addError(
              `Expected parameter type, found "${pType ? pType.value : 'end of input'}".`,
              'Specify a valid type such as int, float, or char before the parameter name.',
              pType,
            );
            break;
          }
          advance();
          const pName = peek();
          if (!pName || pName.type !== 'IDENTIFIER') {
            addError(
              `Expected parameter identifier after "${pType.value}".`,
              'Provide a valid variable name for the function parameter.',
              pName,
            );
            break;
          }
          advance();
          params.push({
            name: pName.value,
            dataType: pType.value,
            line: pName.line,
            column: pName.column,
          });
        } while (matchValues(','));
      }
    }

    expectValue(')', 'Missing closing parenthesis ")" in function parameter list.', 'Add ")" to close the function parameter list.');

    const block = parseBlock();
    return {
      type: 'FunctionDeclaration',
      name: nameTok.value,
      dataType: typeTok.value,
      params,
      body: block ? block.body : [],
      line: typeTok.line,
      column: typeTok.column,
    };
  }

  function parseStatement(): ASTNode | null {
    const tok = peek();
    if (!tok) return null;

    if (tok.value === ';') {
      advance();
      return {
        type: 'EmptyStatement',
        line: tok.line,
        column: tok.column,
      };
    }

    if (tok.value === '{') {
      return parseBlock();
    }

    if (isTypeStart()) {
      return parseVariableDeclaration(true);
    }

    if (tok.value === 'if') {
      return parseIfStatement();
    }

    if (tok.value === 'while') {
      return parseWhileStatement();
    }

    if (tok.value === 'for') {
      return parseForStatement();
    }

    if (tok.value === 'return') {
      return parseReturnStatement();
    }

    return parseExpressionStatement();
  }

  function parseBlock(): ASTNode | null {
    const openTok = expectValue(
      '{',
      'Expected opening brace "{" to start block.',
      'Add "{" before the block statements.',
    );
    if (!openTok) return null;

    const body: ASTNode[] = [];
    while (!isAtEnd() && !checkValue('}')) {
      const startPos = pos;
      const stmt = parseStatement();
      if (stmt) body.push(stmt);
      if (pos === startPos && !isAtEnd()) {
        advance();
      }
    }

    if (!checkValue('}')) {
      addError(
        `Missing closing brace "}" for block opened at line ${openTok.line}.`,
        'Add a matching "}" to close the code block.',
        openTok,
      );
    } else {
      advance();
    }

    return {
      type: 'BlockStatement',
      line: openTok.line,
      column: openTok.column,
      body,
    };
  }

  function parseVariableDeclaration(expectSemicolon: boolean): ASTNode | null {
    const startTok = peek()!;
    let isConst = false;

    if (checkValue('const')) {
      isConst = true;
      advance();
    }

    const typeTok = peek();
    if (!typeTok || !TYPE_KEYWORDS.has(typeTok.value)) {
      addError(
        `Expected data type (int, float, char) after "const", found "${typeTok ? typeTok.value : 'end of input'}".`,
        'Provide a valid data type such as "const int MAX = 10;".',
        typeTok,
      );
      synchronize();
      return null;
    }
    advance();

    const declarations: ASTNode[] = [];

    do {
      const idTok = peek();
      if (!idTok || idTok.type !== 'IDENTIFIER') {
        addError(
          `Expected variable name after "${typeTok.value}", found "${idTok ? idTok.value : 'end of input'}".`,
          'Provide a valid variable identifier (e.g., int a;).',
          idTok,
        );
        synchronize();
        return null;
      }
      advance();

      let arraySize: number | undefined;
      if (matchValues('[')) {
        const sizeTok = peek();
        if (!sizeTok || sizeTok.type !== 'INTEGER_CONSTANT') {
          addError(
            'Array declaration requires a positive integer constant size.',
            'Specify an integer size inside brackets, e.g., int buf[10];.',
            sizeTok,
          );
        } else {
          arraySize = parseInt(sizeTok.value, 10);
          advance();
        }
        expectValue(']', 'Missing closing bracket "]" in array declaration.', 'Add "]" after the array length.');
      }

      let init: ASTNode | null = null;
      if (matchValues('=')) {
        init = parseExpression();
        if (!init) {
          addError(
            `Expected initializer expression after "=" for variable "${idTok.value}".`,
            `Provide a value or expression after "=", e.g., ${idTok.value} = 0;`,
          );
        }
      }

      declarations.push({
        type: 'VariableDeclarator',
        name: idTok.value,
        dataType: typeTok.value,
        isConst,
        arraySize,
        init,
        line: idTok.line,
        column: idTok.column,
      });
    } while (matchValues(','));

    if (expectSemicolon) {
      expectValue(
        ';',
        'Missing semicolon ";" at the end of variable declaration.',
        'Add ";" at the end of the declaration statement.',
      );
    }

    return {
      type: 'VariableDeclaration',
      dataType: typeTok.value,
      isConst,
      declarations,
      line: startTok.line,
      column: startTok.column,
    };
  }

  function parseIfStatement(): ASTNode {
    const ifTok = advance()!;
    expectValue('(', 'Expected "(" after "if".', 'Enclose the if-condition in parentheses: if (a < b) { ... }');
    const condition = parseExpression();
    if (!condition) {
      addError('Missing condition expression inside "if (...)".', 'Add a boolean or comparison expression like "a < b".');
    }
    expectValue(')', 'Missing closing parenthesis ")" after if-condition.', 'Add ")" to close the if-condition.');

    const consequent = parseStatement();
    let alternate: ASTNode | null = null;
    if (matchValues('else')) {
      alternate = parseStatement();
    }

    return {
      type: 'IfStatement',
      condition,
      consequent,
      alternate,
      line: ifTok.line,
      column: ifTok.column,
    };
  }

  function parseWhileStatement(): ASTNode {
    const whileTok = advance()!;
    expectValue('(', 'Expected "(" after "while".', 'Enclose the loop condition in parentheses: while (i < 5) { ... }');
    const condition = parseExpression();
    if (!condition) {
      addError('Missing condition expression inside "while (...)".', 'Add a loop condition such as "i < 5".');
    }
    expectValue(')', 'Missing closing parenthesis ")" after while-condition.', 'Add ")" to close the while-condition.');

    const bodyStmt = parseStatement();
    return {
      type: 'WhileStatement',
      condition,
      body: bodyStmt ? [bodyStmt] : [],
      line: whileTok.line,
      column: whileTok.column,
    };
  }

  function parseForStatement(): ASTNode {
    const forTok = advance()!;
    expectValue('(', 'Expected "(" after "for".', 'Use standard syntax: for (i = 0; i < 5; i = i + 1) { ... }');

    let init: ASTNode | null = null;
    if (!checkValue(';')) {
      if (isTypeStart()) {
        init = parseVariableDeclaration(false);
      } else {
        init = parseExpression();
      }
    }
    expectValue(';', 'Expected ";" after for-loop initializer.', 'Separate for-loop header clauses with semicolons.');

    let test: ASTNode | null = null;
    if (!checkValue(';')) {
      test = parseExpression();
    }
    expectValue(';', 'Expected ";" after for-loop condition.', 'Separate for-loop condition and update with ";".');

    let update: ASTNode | null = null;
    if (!checkValue(')')) {
      update = parseExpression();
    }
    expectValue(')', 'Missing closing parenthesis ")" in for-loop header.', 'Add ")" after the for-loop update clause.');

    const bodyStmt = parseStatement();
    return {
      type: 'ForStatement',
      init,
      test,
      update,
      body: bodyStmt ? [bodyStmt] : [],
      line: forTok.line,
      column: forTok.column,
    };
  }

  function parseReturnStatement(): ASTNode {
    const retTok = advance()!;
    let argument: ASTNode | null = null;

    if (!checkValue(';') && !isAtEnd() && !checkValue('}')) {
      argument = parseExpression();
    }

    expectValue(
      ';',
      'Missing semicolon ";" after return statement.',
      'Terminate the return statement with ";", e.g., return a;.',
    );

    return {
      type: 'ReturnStatement',
      argument,
      line: retTok.line,
      column: retTok.column,
    };
  }

  function parseExpressionStatement(): ASTNode | null {
    const startTok = peek()!;
    const expr = parseExpression();
    if (!expr) {
      addError(
        `Unexpected token "${startTok.value}" where a statement or expression was expected.`,
        'Check statement syntax or remove the unexpected token.',
        startTok,
      );
      synchronize();
      return null;
    }

    expectValue(
      ';',
      `Missing semicolon ";" after statement on line ${startTok.line}.`,
      'Add a semicolon ";" at the end of the statement.',
    );

    return {
      type: 'ExpressionStatement',
      expression: expr,
      line: startTok.line,
      column: startTok.column,
    };
  }

  function parseExpression(): ASTNode | null {
    return parseAssignment();
  }

  function parseAssignment(): ASTNode | null {
    const left = parseLogicalOr();
    if (!left) return null;

    if (checkValue('=')) {
      const opTok = advance()!;
      const right = parseAssignment();
      if (!right) {
        addError(
          'Expected expression on the right-hand side of "=".',
          'Provide a valid value or expression after "=".',
          opTok,
        );
        return left;
      }

      if (left.type !== 'Identifier' && left.type !== 'ArrayAccess') {
        addError(
          'Invalid left-hand side in assignment expression.',
          'The target of an assignment must be a variable identifier or array element.',
          opTok,
        );
      }

      return {
        type: 'AssignmentExpression',
        operator: '=',
        left,
        right,
        line: opTok.line,
        column: opTok.column,
      };
    }

    return left;
  }

  function parseLogicalOr(): ASTNode | null {
    let node = parseLogicalAnd();
    while (node && checkValue('||')) {
      const opTok = advance()!;
      const right = parseLogicalAnd();
      if (!right) {
        addError('Expected right operand after "||".', 'Add a condition expression after "||".', opTok);
        return node;
      }
      node = {
        type: 'BinaryExpression',
        operator: opTok.value,
        left: node,
        right,
        line: opTok.line,
        column: opTok.column,
      };
    }
    return node;
  }

  function parseLogicalAnd(): ASTNode | null {
    let node = parseEquality();
    while (node && checkValue('&&')) {
      const opTok = advance()!;
      const right = parseEquality();
      if (!right) {
        addError('Expected right operand after "&&".', 'Add a condition expression after "&&".', opTok);
        return node;
      }
      node = {
        type: 'BinaryExpression',
        operator: opTok.value,
        left: node,
        right,
        line: opTok.line,
        column: opTok.column,
      };
    }
    return node;
  }

  function parseEquality(): ASTNode | null {
    let node = parseRelational();
    while (node && (checkValue('==') || checkValue('!='))) {
      const opTok = advance()!;
      const right = parseRelational();
      if (!right) {
        addError(`Expected right operand after "${opTok.value}".`, `Provide an expression after "${opTok.value}".`, opTok);
        return node;
      }
      node = {
        type: 'BinaryExpression',
        operator: opTok.value,
        left: node,
        right,
        line: opTok.line,
        column: opTok.column,
      };
    }
    return node;
  }

  function parseRelational(): ASTNode | null {
    let node = parseAdditive();
    while (node && (checkValue('<') || checkValue('>') || checkValue('<=') || checkValue('>='))) {
      const opTok = advance()!;
      const right = parseAdditive();
      if (!right) {
        addError(`Expected right operand after "${opTok.value}".`, `Provide a value or variable after "${opTok.value}".`, opTok);
        return node;
      }
      node = {
        type: 'BinaryExpression',
        operator: opTok.value,
        left: node,
        right,
        line: opTok.line,
        column: opTok.column,
      };
    }
    return node;
  }

  function parseAdditive(): ASTNode | null {
    let node = parseMultiplicative();
    while (node && (checkValue('+') || checkValue('-'))) {
      const opTok = advance()!;
      const right = parseMultiplicative();
      if (!right) {
        addError(`Expected right operand after "${opTok.value}".`, `Add an operand after "${opTok.value}".`, opTok);
        return node;
      }
      node = {
        type: 'BinaryExpression',
        operator: opTok.value,
        left: node,
        right,
        line: opTok.line,
        column: opTok.column,
      };
    }
    return node;
  }

  function parseMultiplicative(): ASTNode | null {
    let node = parseUnary();
    while (node && (checkValue('*') || checkValue('/') || checkValue('%'))) {
      const opTok = advance()!;
      const right = parseUnary();
      if (!right) {
        addError(`Expected right operand after "${opTok.value}".`, `Add an operand after "${opTok.value}".`, opTok);
        return node;
      }
      node = {
        type: 'BinaryExpression',
        operator: opTok.value,
        left: node,
        right,
        line: opTok.line,
        column: opTok.column,
      };
    }
    return node;
  }

  function parseUnary(): ASTNode | null {
    if (checkValue('++') || checkValue('--')) {
      const opTok = advance()!;
      const operand = parseUnary();
      if (!operand) {
        addError(`Expected variable after "${opTok.value}".`, `Provide an identifier after "${opTok.value}".`, opTok);
        return null;
      }
      return {
        type: 'UpdateExpression',
        operator: opTok.value,
        operand,
        prefix: true,
        line: opTok.line,
        column: opTok.column,
      };
    }

    if (checkValue('-') || checkValue('+') || checkValue('!')) {
      const opTok = advance()!;
      const operand = parseUnary();
      if (!operand) {
        addError(`Expected operand after unary "${opTok.value}".`, `Provide an expression after "${opTok.value}".`, opTok);
        return null;
      }
      return {
        type: 'UnaryExpression',
        operator: opTok.value,
        operand,
        prefix: true,
        line: opTok.line,
        column: opTok.column,
      };
    }

    return parsePostfix();
  }

  function parsePostfix(): ASTNode | null {
    let node = parsePrimary();
    if (!node) return null;

    while (true) {
      if (checkValue('++') || checkValue('--')) {
        const opTok = advance()!;
        node = {
          type: 'UpdateExpression',
          operator: opTok.value,
          operand: node,
          prefix: false,
          line: opTok.line,
          column: opTok.column,
        };
      } else if (node.type === 'Identifier' && checkValue('(')) {
        const openTok = advance()!;
        const args: ASTNode[] = [];
        if (!checkValue(')') && !isAtEnd()) {
          do {
            const arg = parseExpression();
            if (arg) args.push(arg);
          } while (matchValues(','));
        }
        expectValue(')', 'Missing closing parenthesis ")" in function call.', 'Add ")" to close the function call arguments.');
        node = {
          type: 'CallExpression',
          callee: node.name,
          arguments: args,
          line: openTok.line,
          column: openTok.column,
        };
      } else if (node.type === 'Identifier' && checkValue('[')) {
        const openTok = advance()!;
        const indexExpr = parseExpression();
        if (!indexExpr) {
          addError('Missing array index expression inside "[...]".', 'Provide an index expression such as arr[0].', openTok);
        }
        expectValue(']', 'Missing closing bracket "]" in array access.', 'Add "]" after the array index.');
        node = {
          type: 'ArrayAccess',
          name: node.name,
          index: indexExpr ?? undefined,
          line: openTok.line,
          column: openTok.column,
        };
      } else {
        break;
      }
    }

    return node;
  }

  function parsePrimary(): ASTNode | null {
    const tok = peek();
    if (!tok) return null;

    if (checkType('INTEGER_CONSTANT')) {
      advance();
      return {
        type: 'Literal',
        literalType: 'int',
        value: parseInt(tok.value, 10),
        line: tok.line,
        column: tok.column,
      };
    }

    if (checkType('FLOAT_CONSTANT')) {
      advance();
      return {
        type: 'Literal',
        literalType: 'float',
        value: parseFloat(tok.value),
        line: tok.line,
        column: tok.column,
      };
    }

    if (checkType('CHAR_CONSTANT')) {
      advance();
      return {
        type: 'Literal',
        literalType: 'char',
        value: tok.value,
        line: tok.line,
        column: tok.column,
      };
    }

    if (checkType('IDENTIFIER')) {
      advance();
      return {
        type: 'Identifier',
        name: tok.value,
        line: tok.line,
        column: tok.column,
      };
    }

    if (checkValue('(')) {
      const openTok = advance()!;
      const expr = parseExpression();
      if (!expr) {
        addError('Empty or invalid expression inside parentheses "(...)".', 'Provide a valid expression inside parentheses.', openTok);
      }
      if (!checkValue(')')) {
        addError(
          `Unmatched opening parenthesis "(" from line ${openTok.line}.`,
          'Add a matching closing parenthesis ")".',
          openTok,
        );
      } else {
        advance();
      }
      return expr;
    }

    return null;
  }

  if (tokens.length === 0) {
    return {
      ast: { type: 'Program', line: 1, column: 1, body: [] },
      errors,
    };
  }

  const ast = parseProgram();
  return {
    ast: errors.length === 0 ? ast : null,
    errors,
  };
}
