import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Code2,
  Cpu,
  FileCode2,
  Layers,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  CompilationHistoryEntry,
  DashboardStats,
} from '../../shared/compilerTypes.ts';
import type { AppPage } from '../components/TopNav.tsx';

interface DashboardPageProps {
  stats: DashboardStats | null;
  loading: boolean;
  onNavigate: (page: AppPage) => void;
  onReopenHistory: (entry: CompilationHistoryEntry) => void;
  onDeleteHistory: (id: number) => void;
  onClearHistory: () => void;
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function computeHistoryEfficiencyScore(entry: CompilationHistoryEntry): number {
  if (entry.status !== 'success' || entry.originalInstructions <= 0) return 0;
  return Math.min(100, Math.round(50 + entry.reductionPercentage * 0.5));
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  stats,
  loading,
  onNavigate,
  onReopenHistory,
  onDeleteHistory,
  onClearHistory,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [minReduction, setMinReduction] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (stats?.recentHistory ?? []).filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (minReduction > 0 && (entry.status !== 'success' || entry.reductionPercentage < minReduction)) {
        return false;
      }
      if (
        q &&
        !entry.title.toLowerCase().includes(q) &&
        !entry.sourceCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [stats?.recentHistory, statusFilter, minReduction, searchQuery]);

  const quickLinks: Array<{
    title: string;
    description: string;
    page: AppPage;
    icon: React.ReactNode;
  }> = [
    {
      title: 'Open Compiler',
      description: 'Write Embedded C code and inspect every compilation phase in real time.',
      page: 'compiler',
      icon: <Code2 className="h-4 w-4 text-blue-400" />,
    },
    {
      title: 'Learn Compiler Phases',
      description: 'Review Module 1–3 architecture, process flows, and EduMCU-16 ISA.',
      page: 'docs',
      icon: <Layers className="h-4 w-4 text-blue-400" />,
    },
    {
      title: 'View Examples',
      description: 'Load curated arithmetic, peephole, dead-code, branch, and loop programs.',
      page: 'examples',
      icon: <FileCode2 className="h-4 w-4 text-blue-400" />,
    },
    {
      title: 'Optimization Analysis',
      description: 'Inspect optimization filter scores, rule yield, and reduction charts.',
      page: 'analytics',
      icon: <BarChart3 className="h-4 w-4 text-blue-400" />,
    },
    {
      title: 'Documentation',
      description: 'Explore academic project details, grammar specs, and REST APIs.',
      page: 'docs',
      icon: <BookOpen className="h-4 w-4 text-blue-400" />,
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-10 px-6 py-8">
      {/* Header Section with Academic Project Attribution (CSA1420) */}
      <section className="flex flex-col justify-between gap-6 border-b border-slate-800/90 pb-8 lg:flex-row lg:items-end">
        <div className="max-w-3xl space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-blue-400">Compiler Design · CSA1420</span>
            <span aria-hidden="true">·</span>
            <span>Guided by Dr. Pushpa Latha S</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
            Design of a Mini Compiler for Embedded Systems Programming with Optimized Target Code Generation
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Converts Embedded C-subset programs through Module 1 (Scanner & Parser), Module 2
            (Three-Address Code Generation), Module 3 (Peephole Optimization & Dead-Code
            Elimination), and Target Pseudo-Assembly Generation for resource-constrained
            microcontrollers.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
            <span>
              <strong className="font-medium text-slate-300">Presented by:</strong>
            </span>
            <span className="font-mono">1924260268 · Dharun Ramesh</span>
            <span aria-hidden="true">/</span>
            <span className="font-mono">192525352 · Yoganjulu Reddy</span>
            <span aria-hidden="true">/</span>
            <span className="font-mono">192525352 · Sethu Madhavan</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('compiler')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            Launch Compiler Workspace
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('examples')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Browse Examples
          </button>
        </div>
      </section>

      {/* 4-Column Live KPI Strip */}
      <section aria-label="Compilation Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
            <div className="text-xs font-medium text-slate-400">Total Compilations</div>
            <div className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums">
              {loading ? '—' : stats?.totalCompilations ?? 0}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              Recorded in local SQLite history
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
            <div className="text-xs font-medium text-slate-400">Successful Compilations</div>
            <div className="mt-2 font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
              {loading ? '—' : stats?.successfulCompilations ?? 0}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              Passed all 7 pipeline phases
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
            <div className="text-xs font-medium text-slate-400">Failed Compilations</div>
            <div className="mt-2 font-mono text-3xl font-semibold text-rose-400 tabular-nums">
              {loading ? '—' : stats?.failedCompilations ?? 0}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              Halted on lexical, syntax, or semantic error
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#11192B] p-5">
            <div className="text-xs font-medium text-slate-400">Average Optimization</div>
            <div className="mt-2 font-mono text-3xl font-semibold text-blue-400 tabular-nums">
              {loading ? '—' : `${(stats?.averageOptimizationPercentage ?? 0).toFixed(1)}%`}
            </div>
            <div className="mt-2 text-xs text-slate-500 tabular-nums">
              {stats?.totalInstructionsEliminated ?? 0} total TAC instructions eliminated
            </div>
          </div>
        </div>
      </section>

      {/* Quick Navigation Cards */}
      <section aria-label="Quick Navigation">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Workbench Navigation
          </h2>
          <span className="text-xs text-slate-500">5 modules</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {quickLinks.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigate(card.page)}
              className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#11192B] p-5 text-left transition-colors hover:border-blue-500/50 hover:bg-[#152038] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <div>
                <div className="flex items-center justify-between">
                  {card.icon}
                  <ArrowRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-400" />
                </div>
                <h3 className="mt-4 font-display text-sm font-semibold text-slate-100">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {card.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Compilation History Table with Interactive Filters & Efficiency Score */}
      <section aria-label="Recent Compilation History" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Recent Compilation History
            </h2>
            <p className="text-xs text-slate-400">
              Filter previous compilations by status or optimization reduction threshold, and reopen directly in the IDE.
            </p>
          </div>

          {stats && stats.recentHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/40 hover:text-rose-300 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear History
            </button>
          )}
        </div>

        {/* Interactive History Filter Bar */}
        {stats && stats.recentHistory.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#11192B] p-1">
                {(['all', 'success', 'failed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === st
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st === 'all' ? 'All Runs' : st === 'success' ? 'Succeeded' : 'Failed'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#11192B] p-1">
                {[0, 1, 25, 50].map((minVal) => (
                  <button
                    key={minVal}
                    type="button"
                    onClick={() => setMinReduction(minVal)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                      minReduction === minVal
                        ? 'bg-slate-800 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {minVal === 0 ? 'Any %' : minVal === 1 ? '> 0%' : `≥ ${minVal}%`}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search history..."
                aria-label="Search compilation history"
                className="w-full rounded-lg border border-slate-800 bg-[#11192B] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#11192B]">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Loading compilation history...
            </div>
          ) : !stats || stats.recentHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-10 text-center">
              <Cpu className="h-8 w-8 text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                No compilation runs recorded yet
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Open the compiler workspace and compile an Embedded C program to populate your
                real-time history and optimization statistics.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('compiler')}
                className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
              >
                Run First Compilation
              </button>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No compilation records match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0D1424] text-slate-400">
                  <tr>
                    <th className="py-3 pl-5 pr-3 font-medium">Program</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 text-right font-medium">Original TAC</th>
                    <th className="px-3 py-3 text-right font-medium">Optimized TAC</th>
                    <th className="px-3 py-3 text-right font-medium">Reduction</th>
                    <th className="px-3 py-3 text-right font-medium">Filter Score</th>
                    <th className="px-3 py-3 font-medium">Compiled At</th>
                    <th className="py-3 pl-3 pr-5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredHistory.map((entry) => {
                    const effScore = computeHistoryEfficiencyScore(entry);
                    return (
                      <tr
                        key={entry.id}
                        className="transition-colors hover:bg-slate-800/35"
                      >
                        <td className="py-3 pl-5 pr-3">
                          <div className="font-mono font-medium text-slate-100">{entry.title}</div>
                          <div className="mt-0.5 max-w-xs truncate font-mono text-[11px] text-slate-500">
                            {entry.sourceCode.replace(/\s+/g, ' ').trim() || '(empty program)'}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {entry.status === 'success' ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Succeeded
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-rose-400">
                              <XCircle className="h-3.5 w-3.5" />
                              Failed ({entry.failedPhase ?? 'error'})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                          {entry.originalInstructions}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                          {entry.optimizedInstructions}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-medium text-blue-400 tabular-nums">
                          {entry.status === 'success'
                            ? `${entry.reductionPercentage.toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-medium text-amber-300 tabular-nums">
                          {entry.status === 'success' ? `${effScore}/100` : '—'}
                        </td>
                        <td className="px-3 py-3 text-slate-400 tabular-nums whitespace-nowrap">
                          {formatTimestamp(entry.createdAt)}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onReopenHistory(entry)}
                              className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-blue-500/60 hover:text-blue-300"
                            >
                              Reopen
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteHistory(entry.id)}
                              aria-label={`Delete compilation ${entry.title}`}
                              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
