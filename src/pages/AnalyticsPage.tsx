import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, SlidersHorizontal, XCircle } from 'lucide-react';
import type {
  CompilationResult,
  DashboardStats,
} from '../../shared/compilerTypes.ts';

interface AnalyticsPageProps {
  result: CompilationResult | null;
  stats: DashboardStats | null;
  onOpenCompiler: () => void;
}

type AnalyticsFilterMode = 'all' | 'peephole' | 'dead_code' | 'target';

const FILTER_TABS: Array<{ id: AnalyticsFilterMode; label: string }> = [
  { id: 'all', label: 'All Optimization Passes' },
  { id: 'peephole', label: 'Peephole Filter' },
  { id: 'dead_code', label: 'Dead-Code Filter' },
  { id: 'target', label: 'Target & Register Efficiency' },
];

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  result,
  stats,
  onOpenCompiler,
}) => {
  const [filterMode, setFilterMode] = useState<AnalyticsFilterMode>('all');
  const [minReductionFilter, setMinReductionFilter] = useState<number>(0);

  const opt = result?.optimization;
  const scores = opt?.filter_scores;
  const orig = opt?.original_instructions ?? 0;
  const afterPeep = opt?.peephole_instructions ?? 0;
  const finalOpt = opt?.optimized_instructions ?? 0;
  const removed = opt?.instructions_removed ?? 0;
  const peepRemoved = opt?.peephole_removed ?? 0;
  const dceRemoved = opt?.dead_code_removed ?? 0;
  const pct = opt?.reduction_percentage ?? 0;

  const stageChartData = useMemo(() => {
    const allStages = [
      { id: 'orig', stage: 'Original TAC', count: orig, color: '#64748B' },
      { id: 'peep', stage: 'After Peephole', count: afterPeep, color: '#3B82F6' },
      { id: 'dce', stage: 'After Dead-Code', count: finalOpt, color: '#10B981' },
      {
        id: 'target',
        stage: 'Target Pseudo-ASM',
        count: result?.target_code.length ?? 0,
        color: '#F59E0B',
      },
    ];
    if (filterMode === 'peephole') return allStages.filter((s) => s.id === 'orig' || s.id === 'peep');
    if (filterMode === 'dead_code') return allStages.filter((s) => s.id === 'peep' || s.id === 'dce');
    if (filterMode === 'target') return allStages.filter((s) => s.id === 'dce' || s.id === 'target');
    return allStages;
  }, [orig, afterPeep, finalOpt, result?.target_code.length, filterMode]);

  const filterScoreData = useMemo(() => {
    if (!scores) return [];
    const items = [
      { id: 'overall', label: 'Overall Score', score: scores.overall_score, color: '#3B82F6' },
      { id: 'peephole', label: 'Peephole Filter', score: scores.peephole_filter_score, color: '#F59E0B' },
      { id: 'dead_code', label: 'Dead-Code Filter', score: scores.dead_code_filter_score, color: '#10B981' },
      { id: 'compact', label: 'Code Compactness', score: scores.code_compactness_score, color: '#38BDF8' },
      { id: 'target', label: 'Register Efficiency', score: scores.register_efficiency_score, color: '#A78BFA' },
    ];
    if (filterMode === 'peephole') return items.filter((i) => i.id === 'overall' || i.id === 'peephole' || i.id === 'compact');
    if (filterMode === 'dead_code') return items.filter((i) => i.id === 'overall' || i.id === 'dead_code' || i.id === 'compact');
    if (filterMode === 'target') return items.filter((i) => i.id === 'overall' || i.id === 'target' || i.id === 'compact');
    return items;
  }, [scores, filterMode]);

  const historyChartData = useMemo(
    () =>
      (stats?.recentHistory ?? [])
        .filter((h) => h.status === 'success' && h.reductionPercentage >= minReductionFilter)
        .slice(0, 8)
        .reverse()
        .map((h, idx) => ({
          name: `#${idx + 1} ${h.title.replace(/\.c$/, '')}`.slice(0, 14),
          original: h.originalInstructions,
          optimized: h.optimizedInstructions,
          reduction: h.reductionPercentage,
        })),
    [stats?.recentHistory, minReductionFilter],
  );

  const peepShare = orig > 0 ? Math.min(100, (peepRemoved / orig) * 100) : 0;
  const dceShare = orig > 0 ? Math.min(100, (dceRemoved / orig) * 100) : 0;

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-6 py-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Optimization Analytics & Filter Scores
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Filterable analysis of peephole optimization, dead-code elimination, register efficiency,
            and instruction reduction calculated directly from actual compiler output.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCompiler}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          Modify & Recompile
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {!result ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#11192B] p-12 text-center">
          <p className="text-base font-medium text-slate-200">
            No active compilation analyzed yet
          </p>
          <p className="mt-1.5 max-w-md text-xs text-slate-400">
            Compile an Embedded C program in the Compiler Workspace to measure original vs.
            optimized instruction counts and optimization filter scores.
          </p>
          <button
            type="button"
            onClick={onOpenCompiler}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            Open Compiler Workspace
          </button>
        </div>
      ) : (
        <>
          {/* Interactive Optimization Pass Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#11192B] p-1">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === tab.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {scores && (
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span>Overall Filter Score:</span>
                <span className="font-mono text-sm font-semibold text-blue-400 tabular-nums">
                  {scores.overall_score} / 100
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-400">Grade {scores.grade}</span>
              </div>
            )}
          </div>

          {/* 4-Column Comparison Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
              <div className="text-xs text-slate-400">Original Instructions</div>
              <div className="mt-2 font-mono text-3xl font-semibold text-slate-100 tabular-nums">
                {orig}
              </div>
              <div className="mt-2 text-xs text-slate-500">Unoptimized Three-Address Code</div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
              <div className="text-xs text-slate-400">Optimized Instructions</div>
              <div className="mt-2 font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
                {finalOpt}
              </div>
              <div className="mt-2 text-xs text-slate-500">After peephole + dead-code passes</div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
              <div className="text-xs text-slate-400">Instructions Eliminated</div>
              <div className="mt-2 font-mono text-3xl font-semibold text-amber-400 tabular-nums">
                {removed}
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {peepRemoved} peephole · {dceRemoved} dead-code
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
              <div className="text-xs text-slate-400">Code Reduction Percentage</div>
              <div className="mt-2 font-mono text-3xl font-semibold text-blue-400 tabular-nums">
                {pct.toFixed(2)}%
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs">
                {result.success ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Compilation Succeeded</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5 text-rose-400" />
                    <span className="text-rose-400">Compilation Failed</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Filter Scores Breakdown & Score Chart */}
          {scores && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#11192B] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-100">
                      Compiler Optimization Filter Scores
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Calculated live from actual instruction reduction, peephole rule yield,
                      dead-code pruning, and EduMCU-16 register usage.
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-2xl font-bold text-blue-400 tabular-nums">
                      {scores.overall_score}
                    </div>
                    <div className="text-xs text-emerald-400 font-medium">
                      Grade {scores.grade}
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5 pt-1">
                  {filterScoreData.map((item) => (
                    <div key={item.id}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-slate-300">{item.label}</span>
                        <span className="font-mono font-medium text-slate-100 tabular-nums">
                          {item.score} / 100
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, item.score)}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#11192B] p-6 flex flex-col">
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Filter Score Distribution (0–100)
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Visualizing scores for the currently selected optimization filter view.
                </p>

                <div className="mt-4 h-60 w-full flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={filterScoreData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={{ stroke: '#1E293B' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          borderColor: '#1E293B',
                          borderRadius: '8px',
                          fontSize: '12px',
                          color: '#E2E8F0',
                        }}
                      />
                      <Bar dataKey="score" name="Score (/100)" radius={[6, 6, 0, 0]} maxBarSize={48}>
                        {filterScoreData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Formula & Stage Instruction Comparison */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-6 space-y-5">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Reduction Formula & Pass Contribution
                </h2>
                <p className="mt-1 font-mono text-xs text-slate-400">
                  ((Original - Optimized) / Original) × 100
                  {orig > 0
                    ? ` = ((${orig} - ${finalOpt}) / ${orig}) × 100 = ${pct.toFixed(2)}%`
                    : ' = 0.00% (0 instructions safely handled)'}
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Total Instruction Reduction</span>
                    <span className="font-mono font-medium text-blue-400 tabular-nums">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Peephole Optimization Contribution</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {peepRemoved} instr ({peepShare.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${peepShare}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Dead-Code Elimination Contribution</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {dceRemoved} instr ({dceShare.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${dceShare}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4">
                <div className="text-xs font-medium text-slate-300">
                  Optimization Techniques Applied
                </div>
                {opt && opt.techniques_applied.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-400">
                    {opt.techniques_applied.map((tech) => (
                      <li key={tech} className="flex items-center justify-between">
                        <span>{tech}</span>
                        <span className="font-mono text-emerald-400 tabular-nums">
                          {result.peephole_report?.rulesSummary[tech]
                            ? `${result.peephole_report.rulesSummary[tech]}×`
                            : 'Active'}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No optimizations were required for this program.
                  </p>
                )}
              </div>
            </div>

            {/* Stage Instruction Count Bar Chart */}
            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-6 flex flex-col">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Instruction Count Across Compiler Stages
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Comparison filtered by active pass selection.
              </p>

              <div className="mt-5 h-64 w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stageChartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="stage"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={{ stroke: '#1E293B' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E2E8F0',
                      }}
                    />
                    <Bar dataKey="count" name="Instructions" radius={[6, 6, 0, 0]} maxBarSize={56}>
                      {stageChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Before & After Instruction Comparison */}
          <div className="rounded-xl border border-slate-800 bg-[#11192B] overflow-hidden">
            <div className="border-b border-slate-800 px-6 py-4">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Before & After Instruction Comparison
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Side-by-side view of unoptimized intermediate code versus final optimized intermediate code.
              </p>
            </div>

            <div className="grid grid-cols-1 divide-y divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              <div className="p-5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">Before Optimization (Raw TAC)</span>
                  <span className="font-mono text-slate-500 tabular-nums">{orig} instructions</span>
                </div>
                <pre className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 font-mono text-xs leading-6 text-slate-300 overflow-x-auto">
                  {result.intermediate_code.length > 0
                    ? result.intermediate_code
                        .map((i) => `${String(i.id).padStart(2, ' ')}  ${i.text}`)
                        .join('\n')
                    : '(empty)'}
                </pre>
              </div>

              <div className="p-5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-emerald-400">
                    After Optimization (Peephole + Dead-Code)
                  </span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {finalOpt} instructions
                  </span>
                </div>
                <pre className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 font-mono text-xs leading-6 text-emerald-200 overflow-x-auto">
                  {result.dead_code_eliminated_code.length > 0
                    ? result.dead_code_eliminated_code
                        .map((i) => `${String(i.id).padStart(2, ' ')}  ${i.text}`)
                        .join('\n')
                    : '(empty)'}
                </pre>
              </div>
            </div>
          </div>

          {/* Historical Compilations Chart with Threshold Filter */}
          {(stats?.recentHistory.length ?? 0) > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#11192B] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Recent Compilations: Original vs. Optimized Instructions
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Filter recorded runs by minimum optimization reduction percentage.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-slate-400">Min Reduction:</span>
                  <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                    {[0, 20, 40, 60].map((threshold) => (
                      <button
                        key={threshold}
                        type="button"
                        onClick={() => setMinReductionFilter(threshold)}
                        className={`rounded px-2 py-1 font-mono text-xs transition-colors ${
                          minReductionFilter === threshold
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {threshold === 0 ? 'All' : `≥${threshold}%`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {historyChartData.length === 0 ? (
                <div className="mt-6 rounded-lg border border-slate-800 bg-[#0B1120] p-6 text-center text-xs text-slate-400">
                  No recorded compilations meet the ≥{minReductionFilter}% reduction threshold.
                </div>
              ) : (
                <div className="mt-5 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={historyChartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={{ stroke: '#1E293B' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          borderColor: '#1E293B',
                          borderRadius: '8px',
                          fontSize: '12px',
                          color: '#E2E8F0',
                        }}
                      />
                      <Bar dataKey="original" name="Original TAC" fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="optimized" name="Optimized TAC" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
