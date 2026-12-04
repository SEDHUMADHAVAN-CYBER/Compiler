import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Scissors, Sparkles } from 'lucide-react';
import type {
  DeadCodeReport,
  FilterScoreBreakdown,
  PeepholeReport,
} from '../../../shared/compilerTypes.ts';

interface PeepholePanelProps {
  report: PeepholeReport | null;
  filterScores?: FilterScoreBreakdown | null;
}

export const PeepholeOptimizationPanel: React.FC<PeepholePanelProps> = ({
  report,
  filterScores,
}) => {
  const [selectedRule, setSelectedRule] = useState<string>('ALL');

  const ruleOptions = useMemo(() => {
    if (!report) return [];
    const names = Array.from(new Set(report.transformations.map((t) => t.ruleName)));
    return names;
  }, [report]);

  const filteredTransformations = useMemo(() => {
    if (!report) return [];
    if (selectedRule === 'ALL') return report.transformations;
    return report.transformations.filter((t) => t.ruleName === selectedRule);
  }, [report, selectedRule]);

  if (!report) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No peephole optimization output</p>
        <p className="mt-1 text-xs text-slate-500">
          Compile a program to inspect constant folding, algebraic simplification, strength reduction, and redundant assignment removal.
        </p>
      </div>
    );
  }

  const delta = report.instructionsBefore - report.instructionsAfter;
  const peepholeScore = filterScores?.peephole_filter_score ?? 0;

  return (
    <div className="flex h-full flex-col overflow-auto">
      {/* Compact Metric Strip including Live Peephole Filter Score */}
      <div className="grid grid-cols-2 divide-x divide-slate-800 border-b border-slate-800 bg-[#0F172A] sm:grid-cols-4">
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">Before Peephole</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-slate-100 tabular-nums">
            {report.instructionsBefore}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">After Peephole</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            {report.instructionsAfter}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">Rules Applied</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-blue-400 tabular-nums">
            {report.transformations.length}
            {delta > 0 && (
              <span className="ml-2 text-xs font-normal text-emerald-400">
                (-{delta} instr)
              </span>
            )}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">Peephole Filter Score</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-amber-400 tabular-nums">
            {peepholeScore}
            <span className="text-xs font-normal text-slate-500"> / 100</span>
          </div>
        </div>
      </div>

      {/* Transformation Log with Interactive Rule Filter */}
      <div className="border-b border-slate-800 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-xs font-semibold text-slate-200">
            Applied Optimization Rules
          </h4>
          <span className="text-xs text-slate-500 tabular-nums">
            Showing {filteredTransformations.length} of {report.transformations.length} transformation(s)
          </span>
        </div>

        {ruleOptions.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-1 rounded-lg bg-slate-900 p-1 w-fit">
            <button
              type="button"
              onClick={() => setSelectedRule('ALL')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedRule === 'ALL'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All Rules ({report.transformations.length})
            </button>
            {ruleOptions.map((ruleName) => {
              const count = report.rulesSummary[ruleName] ?? 0;
              return (
                <button
                  key={ruleName}
                  type="button"
                  onClick={() => setSelectedRule(ruleName)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedRule === ruleName
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ruleName} ({count})
                </button>
              );
            })}
          </div>
        )}

        {report.transformations.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3.5 py-3 text-xs text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>No redundant peephole patterns found — intermediate instructions are already compact.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#0F172A]">
            {filteredTransformations.map((t, idx) => (
              <div key={`${t.ruleId}-${idx}`} className="px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="font-semibold text-amber-300">{t.ruleId}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-200">{t.ruleName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-slate-500">TAC #{t.lineIndex}</span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 font-mono">
                  <span className="rounded bg-slate-900 px-2 py-0.5 text-rose-300 line-through">
                    {t.originalInstructions.join(' ; ')}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  <span className="rounded bg-slate-900 px-2 py-0.5 text-emerald-300">
                    {t.optimizedInstruction ?? '(removed)'}
                  </span>
                </div>

                <p className="mt-1.5 text-slate-400">{t.reason}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Side-by-Side Comparison */}
      <div className="grid grid-cols-1 divide-y divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <div className="mb-2 text-xs font-medium text-slate-400">Original TAC</div>
          <pre className="rounded-lg border border-slate-800 bg-[#0B1120] p-3 font-mono text-xs leading-6 text-slate-300 overflow-x-auto">
            {report.originalInstructions.length > 0
              ? report.originalInstructions
                  .map((i) => `${String(i.id).padStart(2, ' ')}  ${i.text}`)
                  .join('\n')
              : '(empty)'}
          </pre>
        </div>
        <div className="p-4">
          <div className="mb-2 text-xs font-medium text-emerald-400">Peephole-Optimized TAC</div>
          <pre className="rounded-lg border border-slate-800 bg-[#0B1120] p-3 font-mono text-xs leading-6 text-emerald-200 overflow-x-auto">
            {report.optimizedInstructions.length > 0
              ? report.optimizedInstructions
                  .map((i) => `${String(i.id).padStart(2, ' ')}  ${i.text}`)
                  .join('\n')
              : '(empty)'}
          </pre>
        </div>
      </div>
    </div>
  );
};

interface DeadCodePanelProps {
  report: DeadCodeReport | null;
  filterScores?: FilterScoreBreakdown | null;
}

const CATEGORY_LABEL: Record<string, string> = {
  unreachable: 'Unreachable Code',
  dead_assignment: 'Dead Assignment',
  unused_declaration: 'Unused Variable',
};

const DCE_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'dead_assignment', label: 'Dead Assignments' },
  { id: 'unreachable', label: 'Unreachable Code' },
  { id: 'unused_declaration', label: 'Unused Variables' },
];

export const DeadCodePanel: React.FC<DeadCodePanelProps> = ({
  report,
  filterScores,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const filteredDead = useMemo(() => {
    if (!report) return [];
    if (categoryFilter === 'ALL') return report.deadInstructions;
    return report.deadInstructions.filter((d) => d.category === categoryFilter);
  }, [report, categoryFilter]);

  if (!report) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No dead-code analysis available</p>
        <p className="mt-1 text-xs text-slate-500">
          Compile a program to run backward liveness analysis and unreachable code detection.
        </p>
      </div>
    );
  }

  const dceScore = filterScores?.dead_code_filter_score ?? 0;

  return (
    <div className="flex h-full flex-col overflow-auto">
      {/* Metric Strip including Dead-Code Filter Score */}
      <div className="grid grid-cols-2 divide-x divide-slate-800 border-b border-slate-800 bg-[#0F172A] sm:grid-cols-4">
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">Input TAC</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-slate-100 tabular-nums">
            {report.instructionsBefore}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">Live TAC</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            {report.instructionsAfter}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">Eliminated</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-rose-400 tabular-nums">
            {report.eliminatedCount}
            {report.unusedVariables.length > 0 && (
              <span className="ml-2 text-xs font-normal text-amber-300">
                +{report.unusedVariables.length} var(s)
              </span>
            )}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-400">Dead-Code Filter Score</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            {dceScore}
            <span className="text-xs font-normal text-slate-500"> / 100</span>
          </div>
        </div>
      </div>

      {/* Eliminated Dead Instructions & Interactive Category Filter */}
      <div className="border-b border-slate-800 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-xs font-semibold text-slate-200">
            Identified Dead Code & Unused Declarations
          </h4>
          {report.unusedVariables.length > 0 && (
            <span className="font-mono text-xs text-amber-300">
              Unused vars: {report.unusedVariables.join(', ')}
            </span>
          )}
        </div>

        {report.deadInstructions.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-1 rounded-lg bg-slate-900 p-1 w-fit">
            {DCE_FILTERS.map((opt) => {
              const count =
                opt.id === 'ALL'
                  ? report.deadInstructions.length
                  : report.deadInstructions.filter((d) => d.category === opt.id).length;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === opt.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {report.deadInstructions.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3.5 py-3 text-xs text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>All instructions and declared variables are live and reachable.</span>
          </div>
        ) : filteredDead.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/50 px-3.5 py-3 text-xs text-slate-400">
            No items match the selected dead-code filter category.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#0F172A]">
            {filteredDead.map((item, idx) => (
              <div key={`${item.instructionId}-${idx}`} className="px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Scissors className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  <span className="font-medium text-rose-300">
                    {CATEGORY_LABEL[item.category] ?? item.category}
                  </span>
                  {item.sourceLine && (
                    <>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        Line {item.sourceLine}
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-1.5 font-mono text-rose-300/90 line-through">
                  {item.text}
                </div>
                <p className="mt-1 text-slate-400">{item.reason}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Final Live TAC & Reconstructed Optimized Representation */}
      <div className="grid grid-cols-1 divide-y divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <div className="mb-2 text-xs font-medium text-emerald-400">
            Final Optimized Intermediate Code (Live TAC)
          </div>
          <pre className="rounded-lg border border-slate-800 bg-[#0B1120] p-3 font-mono text-xs leading-6 text-emerald-200 overflow-x-auto">
            {report.liveInstructions.length > 0
              ? report.liveInstructions
                  .map((i) => `${String(i.id).padStart(2, ' ')}  ${i.text}`)
                  .join('\n')
              : '(no live instructions)'}
          </pre>
        </div>

        <div className="p-4">
          <div className="mb-2 text-xs font-medium text-slate-300">
            Optimized Program Representation
          </div>
          <pre className="rounded-lg border border-slate-800 bg-[#0B1120] p-3 font-mono text-xs leading-6 text-slate-200 overflow-x-auto">
            {report.optimizedSourcePreview || '(empty program)'}
          </pre>
        </div>
      </div>
    </div>
  );
};
