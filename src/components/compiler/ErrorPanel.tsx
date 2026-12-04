import React from 'react';
import { AlertCircle, CheckCircle2, ArrowUpRight } from 'lucide-react';
import type { CompilerError } from '../../../shared/compilerTypes.ts';

interface ErrorPanelProps {
  errors: CompilerError[];
  hasCompiled: boolean;
  onJumpToError?: (line: number, column: number) => void;
}

export const ErrorPanel: React.FC<ErrorPanelProps> = ({
  errors,
  hasCompiled,
  onJumpToError,
}) => {
  if (!hasCompiled) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No diagnostics yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Run Compile to check lexical, syntax, and semantic rules.
        </p>
      </div>
    );
  }

  if (errors.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <CheckCircle2 className="h-8 w-8 text-emerald-400" />
        <p className="mt-3 text-sm font-medium text-slate-100">
          Compilation succeeded with zero errors
        </p>
        <p className="mt-1 text-xs text-slate-400">
          All lexical, syntax, and semantic checks passed cleanly.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-auto">
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-4 py-2.5 text-xs">
        <span className="font-medium text-rose-400 tabular-nums">
          {errors.length} compilation error{errors.length === 1 ? '' : 's'} found
        </span>
        <span className="text-slate-500">Select an error to jump to source line</span>
      </div>

      <div className="divide-y divide-slate-800/80 p-4 space-y-3">
        {errors.map((err, idx) => (
          <div
            key={`${err.type}-${err.line}-${err.column}-${idx}`}
            className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-3.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                <span className="font-semibold text-rose-300">{err.type}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  Line {err.line}, Column {err.column}
                </span>
              </div>

              {onJumpToError && (
                <button
                  type="button"
                  onClick={() => onJumpToError(err.line, err.column)}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-xs text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Jump to line
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>

            <p className="mt-2 text-sm text-slate-100">{err.description}</p>
            <p className="mt-1.5 text-slate-400">
              <span className="font-medium text-amber-300">Suggested fix: </span>
              {err.suggestion}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
