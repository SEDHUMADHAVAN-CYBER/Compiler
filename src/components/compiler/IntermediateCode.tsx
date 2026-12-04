import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import type { TACInstruction } from '../../../shared/compilerTypes.ts';

interface IntermediateCodeProps {
  instructions: TACInstruction[];
  onSelectLocation?: (line: number, column: number) => void;
}

export const IntermediateCode: React.FC<IntermediateCodeProps> = ({
  instructions,
  onSelectLocation,
}) => {
  const [copied, setCopied] = useState(false);

  if (instructions.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No Three-Address Code emitted</p>
        <p className="mt-1 text-xs text-slate-500">
          Compile a valid Embedded C program to inspect generated Three-Address Code instructions.
        </p>
      </div>
    );
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(instructions.map((i) => i.text).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-400">
          <span className="font-medium text-slate-200">Three-Address Code (TAC)</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{instructions.length} instructions</span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy TAC'}
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left font-mono text-xs">
          <thead className="sticky top-0 border-b border-slate-800 bg-[#0F172A] font-sans text-slate-400">
            <tr>
              <th className="w-12 py-2 pl-4 pr-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Instruction</th>
              <th className="w-24 px-3 py-2 font-medium">Opcode</th>
              <th className="w-20 py-2 pl-2 pr-4 text-right font-medium">Src Line</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50">
            {instructions.map((inst) => {
              const isLabel = inst.op === 'LABEL' || inst.op === 'FUNC_BEGIN' || inst.op === 'FUNC_END';
              const isControl =
                inst.op === 'GOTO' ||
                inst.op === 'IF_FALSE' ||
                inst.op === 'IF_TRUE' ||
                inst.op === 'RETURN';

              return (
                <tr
                  key={inst.id}
                  onClick={() => inst.sourceLine && onSelectLocation?.(inst.sourceLine, 1)}
                  className="cursor-pointer transition-colors hover:bg-slate-800/40"
                >
                  <td className="py-2 pl-4 pr-2 text-slate-500 tabular-nums">{inst.id}</td>
                  <td
                    className={`px-3 py-2 ${
                      isLabel
                        ? 'font-semibold text-amber-300'
                        : isControl
                        ? 'text-blue-300'
                        : 'text-slate-100'
                    }`}
                  >
                    {inst.text}
                  </td>
                  <td className="px-3 py-2 text-slate-400">{inst.op}</td>
                  <td className="py-2 pl-2 pr-4 text-right text-slate-500 tabular-nums">
                    {inst.sourceLine ? `L${inst.sourceLine}` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
