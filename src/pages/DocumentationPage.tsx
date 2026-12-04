import React, { useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';

interface DocumentationPageProps {
  onOpenCompiler: () => void;
}

const SECTIONS = [
  { id: 'academic', label: '00. Project Overview (CSA1420)' },
  { id: 'architecture', label: '01. System Architecture' },
  { id: 'grammar', label: '02. Module 1: Scanner & Parser' },
  { id: 'tac', label: '03. Module 2: Intermediate Code' },
  { id: 'peephole', label: '04. Module 3: Peephole Rules' },
  { id: 'deadcode', label: '05. Dead-Code & Filter Scores' },
  { id: 'isa', label: '06. EduMCU-16 Target ISA' },
  { id: 'api', label: '07. REST API Reference' },
  { id: 'future', label: '08. Future Scope & Conclusion' },
] as const;

export const DocumentationPage: React.FC<DocumentationPageProps> = ({ onOpenCompiler }) => {
  const [activeSection, setActiveSection] = useState<string>('academic');

  const scrollTo = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(`doc-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-blue-400">
            COMPILER DESIGN – CSA1420 · Guided by Dr. Pushpa Latha S
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Compiler Architecture & Academic Reference Documentation
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Complete alignment with project presentation modules, literature review, optimization
            filter scoring formulas, EduMCU-16 pseudo-assembly ISA, and backend REST APIs.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCompiler}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          Try in Compiler
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[250px_1fr]">
        {/* Sticky Table of Contents */}
        <aside className="hidden lg:block">
          <nav aria-label="Documentation Sections" className="sticky top-20 space-y-1">
            {SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollTo(sec.id)}
                className={`block w-full rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  activeSection === sec.id
                    ? 'bg-blue-500/15 text-blue-300'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Documentation Content */}
        <div className="max-w-4xl space-y-12 text-sm leading-relaxed text-slate-300">
          {/* 00. Academic Overview (Pages 1-5 of PDF) */}
          <section id="doc-academic" className="scroll-mt-20 space-y-6">
            <h2 className="font-display text-xl font-semibold text-white">
              00. Academic Project Overview (CSA1420)
            </h2>

            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#11192B] p-5 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-400">Project Title</div>
                <div className="mt-1 font-display text-sm font-semibold text-white">
                  Design of a Mini Compiler for Embedded Systems Programming with Optimized Target
                  Code Generation for Microcontrollers
                </div>
                <div className="mt-3 text-xs text-slate-400">Course & Faculty Guide</div>
                <div className="mt-1 text-xs text-slate-200">
                  COMPILER DESIGN – CSA1420 · Guided by Dr. Pushpa Latha S
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Presented By</div>
                <ul className="mt-1.5 space-y-1 font-mono text-xs text-slate-200">
                  <li>1924260268 – Dharun Ramesh</li>
                  <li>192525352 – Yoganjulu Reddy</li>
                  <li>192525352 – Sethu Madhavan</li>
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5 space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Problem Statement
                </h3>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-400">
                  <li>Embedded systems operate with limited memory, processing power, and resources.</li>
                  <li>Unoptimized code increases execution time and flash/RAM footprint.</li>
                  <li>Translating Embedded C into target instructions requires structured multi-phase analysis.</li>
                  <li>Redundant instructions and unused variables reduce program efficiency.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5 space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Core Objectives
                </h3>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-400">
                  <li>Identify keywords, identifiers, operators, symbols, and constants via lexical analysis.</li>
                  <li>Perform recursive descent syntax checking and AST generation.</li>
                  <li>Generate Three-Address Code (TAC) intermediate representation.</li>
                  <li>Implement Peephole Optimization and Dead-Code Elimination to shrink target code.</li>
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5 space-y-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Literature Review Foundations
              </h3>
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 text-xs text-slate-400">
                <div>
                  <span className="font-medium text-slate-200">Compiler Design Principles:</span>{' '}
                  Classic separation of front-end analysis (lexing, parsing, semantics) and back-end
                  synthesis (IR, optimization, code generation).
                </div>
                <div>
                  <span className="font-medium text-slate-200">Lexical Analysis & Parsing:</span>{' '}
                  Token classification with exact source coordinates and LL recursive descent
                  validation of grammar productions.
                </div>
                <div>
                  <span className="font-medium text-slate-200">Intermediate Code Generation:</span>{' '}
                  Three-Address Code decouples source syntax from target hardware and simplifies
                  local/global data-flow passes.
                </div>
                <div>
                  <span className="font-medium text-slate-200">Peephole & Dead-Code Optimization:</span>{' '}
                  Local window rewrites and backward liveness analysis eliminate redundant stores
                  and unused computations without changing behavior.
                </div>
              </div>
            </div>
          </section>

          {/* 01. Architecture Diagram (Page 9 of PDF) */}
          <section id="doc-architecture" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              01. 3-Module System Architecture Diagram
            </h2>
            <p className="text-slate-400">
              EmbedCC Studio implements the exact three-module compilation workflow sequentially with
              fail-fast error halting so invalid programs never emit misleading target assembly.
            </p>

            <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-[#0D1424] p-6">
              {[
                {
                  step: 'Source Code Input',
                  detail: 'Embedded C-Subset Program (Monaco Editor)',
                  accent: 'border-slate-700',
                },
                {
                  step: 'Module 1 — Embedded C-Subset Scanner & Parser',
                  detail: 'Lexical Analysis (Tokenization) · Recursive Descent Syntax Analysis (AST) · Semantic Validation',
                  accent: 'border-blue-500/50',
                },
                {
                  step: 'Module 2 — Intermediate Code Generation',
                  detail: 'Three-Address Code (TAC) with Temporaries (t1, t2, ...) and Control-Flow Labels (L1, L2, ...)',
                  accent: 'border-sky-500/50',
                },
                {
                  step: 'Module 3 — Code Optimization',
                  detail: 'Peephole Optimization (Rules 1–7) · CFG Backward Liveness Dead-Code Elimination',
                  accent: 'border-emerald-500/50',
                },
                {
                  step: 'Target Code Generation (EduMCU-16 Pseudo-Assembly)',
                  detail: 'Register Allocation (R0–R8) · Final Optimized Target Instructions & Analytics Filter Scores',
                  accent: 'border-amber-500/50',
                },
              ].map((block, idx, arr) => (
                <React.Fragment key={block.step}>
                  <div
                    className={`w-full max-w-2xl rounded-lg border ${block.accent} bg-[#11192B] px-5 py-3 text-center`}
                  >
                    <div className="font-display text-sm font-semibold text-slate-100">
                      {block.step}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">{block.detail}</div>
                  </div>
                  {idx < arr.length - 1 && (
                    <ArrowDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </section>

          {/* 02. Lexical & Grammar Spec */}
          <section id="doc-grammar" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              02. Module 1: Embedded C-Subset Scanner & Parser
            </h2>
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#11192B]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0D1424] text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Token Class</th>
                    <th className="px-4 py-2.5 font-medium">Supported Lexemes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  <tr>
                    <td className="px-4 py-2.5 font-sans text-slate-300">Keywords</td>
                    <td className="px-4 py-2.5 text-blue-300">
                      int, float, char, void, if, else, while, for, return, const
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-sans text-slate-300">Operators</td>
                    <td className="px-4 py-2.5 text-amber-300">
                      + - * / % = == != &lt; &gt; &lt;= &gt;= ++ -- &amp;&amp; || !
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-sans text-slate-300">Symbols</td>
                    <td className="px-4 py-2.5 text-slate-300">; , ( ) &#123; &#125; [ ]</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-sans text-slate-300">Constants</td>
                    <td className="px-4 py-2.5 text-emerald-300">
                      Integer (42), Float (3.14), Character (&apos;A&apos;, &apos;\n&apos;)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 03. Three-Address Code */}
          <section id="doc-tac" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              03. Module 2: Three-Address Code (TAC) Generation
            </h2>
            <p className="text-slate-400">
              Each complex expression is decomposed respecting standard C operator precedence
              (multiplicative before additive before relational) into atomic operations of at most
              three operands. Control-flow constructs emit explicit branch labels.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <pre className="rounded-xl border border-slate-800 bg-[#0D1424] p-4 font-mono text-xs leading-6 text-slate-200">
{`// Source Input
int a, b, c;
a = 10;
b = 20;
c = a + b * 2;`}
              </pre>
              <pre className="rounded-xl border border-slate-800 bg-[#0D1424] p-4 font-mono text-xs leading-6 text-emerald-300">
{`// Generated TAC
a = 10
b = 20
t1 = b * 2
t2 = a + t1
c = t2`}
              </pre>
            </div>
          </section>

          {/* 04. Peephole Optimization */}
          <section id="doc-peephole" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              04. Module 3: Peephole Optimization Rules (Rules 1–7)
            </h2>
            <p className="text-slate-400">
              The peephole optimizer slides a local 1–2 instruction window iteratively until fixed
              point. Every transformation strictly preserves program semantics and explicitly guards
              against division by zero, 32-bit signed integer overflow, and side effects.
            </p>
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#11192B]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0D1424] text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Rule</th>
                    <th className="px-4 py-2.5 font-medium">Technique</th>
                    <th className="px-4 py-2.5 font-medium">Before</th>
                    <th className="px-4 py-2.5 font-medium">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {[
                    ['Rule 1', 'Redundant Assignment', 'a = b; b = a', 'a = b'],
                    ['Rule 2', 'Constant Folding', 't1 = 10 * 2', 't1 = 20'],
                    ['Rule 3', 'Algebraic Simplification', 't1 = a + 0', 't1 = a'],
                    ['Rule 4', 'Multiplication Identity', 't1 = a * 1', 't1 = a'],
                    ['Rule 5', 'Division Identity', 't1 = a / 1', 't1 = a'],
                    ['Rule 6', 'Redundant Temp / Op Removal', 't1 = t2 + 0', 't1 = t2'],
                    ['Rule 7', 'Strength Reduction', 't1 = a * 2', 't1 = a + a'],
                  ].map(([rule, name, before, after]) => (
                    <tr key={rule}>
                      <td className="px-4 py-2.5 font-semibold text-amber-300">{rule}</td>
                      <td className="px-4 py-2.5 font-sans text-slate-200">{name}</td>
                      <td className="px-4 py-2.5 text-rose-300">{before}</td>
                      <td className="px-4 py-2.5 text-emerald-300">{after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 05. Dead-Code Elimination & Filter Scores */}
          <section id="doc-deadcode" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              05. Dead-Code Elimination & Optimization Filter Scores
            </h2>
            <p className="text-slate-400">
              Dead-Code Elimination executes reachability pruning after unconditional{' '}
              <code className="font-mono text-blue-300">return</code>/<code className="font-mono text-blue-300">goto</code>{' '}
              statements followed by backward CFG liveness analysis:
            </p>
            <pre className="rounded-xl border border-slate-800 bg-[#0D1424] p-4 font-mono text-xs leading-6 text-blue-200">
{`OUT[i] = Union( IN[s] ) for all CFG successors s of instruction i
IN[i]  = USE[i] Union ( OUT[i] - DEF[i] )

Filter Score Breakdown (0–100):
  Peephole Filter Score  = min(100, ((peepRemoved*1.2 + ruleApps*0.6) / origTAC) * 100)
  Dead-Code Filter Score = min(100, ((dceRemoved + unusedVars*0.5) / origTAC) * 100)
  Register Efficiency    = clamp(0..100, (1 - max(0, regsUsed - 1) / 8) * 100)
  Code Compactness       = min(100, 50 + reductionPercentage * 0.5)`}
            </pre>
          </section>

          {/* 06. EduMCU-16 ISA */}
          <section id="doc-isa" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              06. EduMCU-16 Educational Pseudo-Assembly ISA
            </h2>
            <p className="text-slate-400">
              The target generator emits <strong className="text-slate-100">EduMCU-16</strong>{' '}
              register-based pseudo-assembly with 8 general registers (<code className="font-mono text-emerald-300">R1–R8</code>)
              and return register <code className="font-mono text-emerald-300">R0</code>. It is clearly
              identified as an educational pseudo-assembly architecture behind a pluggable{' '}
              <code className="font-mono text-blue-300">TargetBackend</code> interface so real AVR,
              ARM Cortex-M, or PIC backends can be attached later.
            </p>
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#11192B]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0D1424] text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Mnemonic</th>
                    <th className="px-4 py-2.5 font-medium">Operands</th>
                    <th className="px-4 py-2.5 font-medium">Semantics</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {[
                    ['LOAD', 'Rd, var', 'Load memory variable into register Rd'],
                    ['MOV', 'Rd, #imm / Rs', 'Move immediate constant or register into Rd'],
                    ['STORE', 'var, Rs', 'Store register Rs back into variable slot'],
                    ['ADD / SUB / MUL / DIV', 'Rd, op2', 'Perform binary arithmetic, storing result in Rd'],
                    ['CMP', 'Ra, op2', 'Compare Ra against op2 and update condition flags'],
                    ['JMP / JZ / JNZ', 'Label', 'Unconditional or zero-flag conditional branch'],
                    ['RET', '—', 'Return control to caller (return value in R0)'],
                  ].map(([op, ops, sem]) => (
                    <tr key={op}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-blue-400">{op}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-200">{ops}</td>
                      <td className="px-4 py-2.5 text-slate-400">{sem}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 07. REST API */}
          <section id="doc-api" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              07. Backend REST API Reference
            </h2>
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#11192B]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0D1424] text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Method & Endpoint</th>
                    <th className="px-4 py-2.5 font-medium">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {[
                    ['POST /api/compiler/compile', 'Executes all 7 phases sequentially, computes optimization filter scores, and logs to SQLite history.'],
                    ['POST /api/compiler/lexical-analysis', 'Runs standalone lexical tokenization and reports lexical errors.'],
                    ['POST /api/compiler/syntax-analysis', 'Runs lexing, recursive descent parsing, AST construction, and semantic checks.'],
                    ['POST /api/compiler/optimize', 'Returns raw TAC, peephole report, dead-code report, and filter score metrics.'],
                    ['GET /api/compiler/examples', 'Returns the curated Embedded C-subset example program library.'],
                    ['GET /api/compiler/history', 'Returns aggregate dashboard statistics and recent SQLite compilation runs.'],
                    ['DELETE /api/compiler/history/:id', 'Deletes a specific compilation record from SQLite history.'],
                    ['GET /api/compiler/health', 'Health-check endpoint verifying API and SQLite database status.'],
                  ].map(([ep, desc]) => (
                    <tr key={ep}>
                      <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">{ep}</td>
                      <td className="px-4 py-2.5 text-slate-400">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 08. Future Scope & Conclusion (Pages 10-11 of PDF) */}
          <section id="doc-future" className="scroll-mt-20 space-y-4 border-t border-slate-800 pt-8">
            <h2 className="font-display text-xl font-semibold text-white">
              08. Future Scope & Conclusion
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5 space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">Future Scope</h3>
                <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-400">
                  <li>
                    <strong className="text-slate-200">Expanded Language Support:</strong> Add
                    pointers, bitwise operations, structs, and interrupt service routines (ISRs).
                  </li>
                  <li>
                    <strong className="text-slate-200">Multiple Microcontroller Backends:</strong>{' '}
                    Implement pluggable code generators targeting AVR, ARM Cortex-M, and PIC
                    instruction sets via the <code className="font-mono">TargetBackend</code> interface.
                  </li>
                  <li>
                    <strong className="text-slate-200">Advanced Optimizations:</strong> Loop
                    invariant code motion, common subexpression elimination, and graph-coloring
                    register allocation.
                  </li>
                  <li>
                    <strong className="text-slate-200">Memory Optimization:</strong> Minimize stack
                    frame footprint and flash usage for ultra-low-power embedded targets.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5 space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">Conclusion</h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  This project demonstrates a complete, working mini compiler for Embedded C-subset
                  programming. The scanner and recursive descent parser accurately classify tokens
                  and detect lexical, syntax, and semantic errors; the intermediate code generator
                  lowers statements into Three-Address Code; and the peephole and dead-code
                  elimination engines systematically remove redundant instructions and unused
                  variables—reducing code size and improving execution efficiency on
                  resource-constrained embedded targets.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
