import React, { useState } from 'react';
import { Copy, Check, Download, Info } from 'lucide-react';
import type { TargetCodeReport } from '../../../shared/compilerTypes.ts';

interface TargetCodeProps {
  report: TargetCodeReport | null;
  filename?: string;
}

export const TargetCode: React.FC<TargetCodeProps> = ({ report, filename = 'output' }) => {
  const [copied, setCopied] = useState(false);

  if (!report) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No target assembly generated</p>
        <p className="mt-1 text-xs text-slate-500">
          Compile a valid program to generate EduMCU-16 educational pseudo-assembly instructions.
        </p>
      </div>
    );
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(report.assemblyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadAsm = () => {
    const cleanBase = filename.replace(/\.[^.]+$/, '') || 'program';
    const blob = new Blob([report.assemblyText + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${cleanBase}.asm`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Architecture Banner (explicit educational pseudo-assembly notice) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-300">
          <Info className="h-4 w-4 text-blue-400 shrink-0" />
          <span className="font-medium text-slate-100">{report.architectureName}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-400 tabular-nums">
            {report.instructions.length} instructions
          </span>
          {report.registersUsed.length > 0 && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono text-slate-400">
                Regs: {report.registersUsed.join(', ')}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy ASM'}
          </button>
          <button
            type="button"
            onClick={handleDownloadAsm}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download .asm
          </button>
        </div>
      </div>

      {/* Educational disclaimer */}
      <div className="border-b border-slate-800/80 bg-slate-900/50 px-4 py-2 text-xs text-slate-400">
        {report.architectureNote}
      </div>

      {/* Register Allocation Summary */}
      {report.registerAssignments && report.registerAssignments.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-800/80 bg-[#0D1424] px-4 py-2 text-xs">
          <span className="font-medium text-slate-400">Register Map:</span>
          {report.registerAssignments.map((entry, idx) => (
            <span key={`${entry.register}-${entry.symbol}-${idx}`} className="font-mono text-slate-300">
              <span className="text-emerald-400">{entry.register}</span>
              <span className="text-slate-600"> ← </span>
              <span>{entry.symbol}</span>
            </span>
          ))}
        </div>
      )}

      {/* Assembly Instruction Listing */}
      <div className="flex-1 overflow-auto p-4">
        <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-3 font-mono text-xs leading-6">
          {report.instructions.map((inst) => {
            const isLabel = Boolean(inst.label && !inst.opcode);
            return (
              <div
                key={inst.lineNumber}
                className="flex items-baseline gap-4 rounded px-2 py-0.5 hover:bg-slate-800/40"
              >
                <span className="w-7 text-right text-slate-600 select-none tabular-nums">
                  {inst.lineNumber}
                </span>
                {isLabel ? (
                  <span className="font-semibold text-amber-300">{inst.label}:</span>
                ) : (
                  <div className="flex flex-1 flex-wrap items-baseline justify-between gap-4">
                    <span>
                      <span className="inline-block w-16 font-semibold text-blue-400">
                        {inst.opcode}
                      </span>
                      <span className="text-slate-100">
                        {inst.operands.map((op, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 && <span className="text-slate-500">, </span>}
                            <span
                              className={
                                op.startsWith('#')
                                  ? 'text-amber-300'
                                  : /^R\d+$/.test(op) || op === 'FP'
                                  ? 'text-emerald-300'
                                  : 'text-slate-200'
                              }
                            >
                              {op}
                            </span>
                          </React.Fragment>
                        ))}
                      </span>
                    </span>
                    {inst.comment && (
                      <span className="text-slate-500">; {inst.comment}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
