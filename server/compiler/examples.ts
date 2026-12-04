import type { ExampleProgram } from '../../shared/compilerTypes.ts';

export const EXAMPLE_PROGRAMS: ExampleProgram[] = [
  {
    id: 'basic-arithmetic',
    title: 'Basic Arithmetic',
    filename: 'basic_arithmetic.c',
    category: 'Arithmetic',
    description:
      'Demonstrates variable declarations, integer assignments, addition expression lowering to Three-Address Code, and register allocation.',
    expectedHighlights: [
      'Generates clean TAC with temporary collapse',
      'Maps arithmetic directly to LOAD / ADD / STORE',
    ],
    code: `int a, b, c;
a = 10;
b = 20;
c = a + b;
return c;`,
  },
  {
    id: 'constant-folding',
    title: 'Constant Folding & Strength Reduction',
    filename: 'constant_folding.c',
    category: 'Optimization',
    description:
      'Evaluates compile-time constant addition (10 + 20 -> 30) and replaces multiplication by 2 with a cheaper addition (a * 2 -> a + a).',
    expectedHighlights: [
      'Rule 2: Constant Folding (10 + 20 -> 30)',
      'Rule 7: Strength Reduction (a * 2 -> a + a)',
    ],
    code: `int a, b;
a = 10 + 20;
b = a * 2;
return b;`,
  },
  {
    id: 'peephole-optimization',
    title: 'Peephole Algebraic Identities',
    filename: 'peephole_identities.c',
    category: 'Optimization',
    description:
      'Shows algebraic simplification removing additive identity (+ 0), multiplicative identity (* 1), division identity (/ 1), and redundant mirror assignments.',
    expectedHighlights: [
      'Rule 3: Algebraic Simplification (a + 0 -> a)',
      'Rule 4 & 5: Identity elimination (* 1, / 1)',
    ],
    code: `int a, b;
a = 10;
b = a + 0;
return b;`,
  },
  {
    id: 'dead-code-elimination',
    title: 'Dead-Code Elimination',
    filename: 'dead_code_demo.c',
    category: 'Dead Code',
    description:
      'Demonstrates backward data-flow liveness analysis pruning unused assignments (b, c) and reporting declared-but-never-read variables.',
    expectedHighlights: [
      'Eliminates b = 20 and c = 30 via liveness analysis',
      'Marks unused variables b and c for removal',
    ],
    code: `int a, b, c;
a = 10;
b = 20;
c = 30;
a = a + 5;
return a;`,
  },
  {
    id: 'conditional-statement',
    title: 'Conditional Branching (if)',
    filename: 'conditional_branch.c',
    category: 'Control Flow',
    description:
      'Compiles a relational comparison and conditional branch into Three-Address Code with control-flow labels and conditional pseudo-assembly jumps.',
    expectedHighlights: [
      'Emits relational comparison and ifFalse jump label',
      'Preserves live variables across control-flow branches',
    ],
    code: `int a, b;
a = 10;
b = 20;

if (a < b) {
    a = a + 5;
}

return a;`,
  },
  {
    id: 'loop-statement',
    title: 'Loop Accumulation (while)',
    filename: 'while_loop.c',
    category: 'Control Flow',
    description:
      'Lowers an iterative while-loop into loop entry/exit labels, back-edge jumps, and liveness-safe accumulation.',
    expectedHighlights: [
      'Generates L1/L2 loop structure with back-edge goto',
      'Maintains loop-carried liveness for sum and i',
    ],
    code: `int i, sum;
i = 0;
sum = 0;

while (i < 5) {
    sum = sum + i;
    i = i + 1;
}

return sum;`,
  },
  {
    id: 'redundant-unreachable',
    title: 'Redundant Assign & Unreachable Code',
    filename: 'redundant_unreachable.c',
    category: 'Dead Code',
    description:
      'Combines Rule 1 mirror assignment elimination (x = y; y = x), algebraic identities, and unreachable statement elimination after return.',
    expectedHighlights: [
      'Rule 1: Removes redundant mirror assignment (y = x)',
      'Eliminates unreachable code placed after return',
    ],
    code: `int x, y, unused;
y = 12 * 1;
x = y;
y = x;
unused = x * 0;
return x;
x = x + 99;`,
  },
  {
    id: 'embedded-adc-filter',
    title: 'Embedded Sensor Calibration',
    filename: 'adc_calibration.c',
    category: 'Embedded Systems',
    description:
      'Simulates an embedded microcontroller ADC reading scaled with compile-time calibration constants, strength reduction, and dead diagnostic pruning.',
    expectedHighlights: [
      'Folds calibration scale (4 * 8 -> 32)',
      'Applies strength reduction (raw * 2 -> raw + raw) & prunes unused debug var',
    ],
    code: `int raw, scaled, offset, debugTemp;
raw = 128;
offset = 4 * 8;
debugTemp = raw + 0;
scaled = raw * 2 + offset / 1;

if (scaled > 255) {
    scaled = 255;
}

return scaled;`,
  },
  {
    id: 'for-loop-pwm',
    title: 'For-Loop PWM Accumulator',
    filename: 'pwm_duty_loop.c',
    category: 'Embedded Systems',
    description:
      'Demonstrates a standard C for-loop with initialization, condition, and increment update lowering into labeled TAC and pseudo-assembly.',
    expectedHighlights: [
      'Parses for-loop init, test, and update clauses',
      'Folds constant duty step (1 * 2 -> 2) and preserves loop accumulator',
    ],
    code: `int i, duty, unusedFlag;
duty = 0;
unusedFlag = 1;

for (i = 0; i < 4; i = i + 1) {
    duty = duty + 1 * 2;
}

return duty;`,
  },
];
