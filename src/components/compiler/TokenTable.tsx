import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Token, TokenType } from '../../../shared/compilerTypes.ts';

interface TokenTableProps {
  tokens: Token[];
  onSelectLocation?: (line: number, column: number) => void;
}

const TOKEN_TYPE_COLOR: Record<TokenType, string> = {
  KEYWORD: 'text-blue-400',
  IDENTIFIER: 'text-slate-100',
  OPERATOR: 'text-amber-400',
  SYMBOL: 'text-slate-400',
  INTEGER_CONSTANT: 'text-emerald-400',
  FLOAT_CONSTANT: 'text-emerald-300',
  CHAR_CONSTANT: 'text-teal-300',
};

const FILTER_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'KEYWORD', label: 'Keywords' },
  { id: 'IDENTIFIER', label: 'Identifiers' },
  { id: 'OPERATOR', label: 'Operators' },
  { id: 'CONSTANTS', label: 'Constants' },
  { id: 'SYMBOL', label: 'Symbols' },
];

export const TokenTable: React.FC<TokenTableProps> = ({ tokens, onSelectLocation }) => {
  const [filter, setFilter] = useState<string>('ALL');
  const [query, setQuery] = useState<string>('');

  const filteredTokens = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tokens.filter((tok) => {
      if (filter === 'CONSTANTS') {
        if (
          tok.type !== 'INTEGER_CONSTANT' &&
          tok.type !== 'FLOAT_CONSTANT' &&
          tok.type !== 'CHAR_CONSTANT'
        ) {
          return false;
        }
      } else if (filter !== 'ALL' && tok.type !== filter) {
        return false;
      }

      if (q && !tok.value.toLowerCase().includes(q) && !tok.type.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tokens, filter, query]);

  if (tokens.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No tokens generated yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Compile your Embedded C program to inspect the lexical token stream.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900 p-1">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === opt.id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-48">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tokens..."
            aria-label="Filter tokens"
            className="w-full rounded-lg border border-slate-800 bg-slate-900/90 py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* High-density Token Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-[#0F172A] text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2.5 pl-4 pr-3 font-medium">Token #</th>
              <th className="px-3 py-2.5 font-medium">Token Value</th>
              <th className="px-3 py-2.5 font-medium">Token Type</th>
              <th className="px-3 py-2.5 text-right font-medium">Line</th>
              <th className="py-2.5 pl-3 pr-4 text-right font-medium">Col</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono">
            {filteredTokens.map((tok) => (
              <tr
                key={`${tok.number}-${tok.line}-${tok.column}`}
                onClick={() => onSelectLocation?.(tok.line, tok.column)}
                className="cursor-pointer transition-colors hover:bg-slate-800/40"
              >
                <td className="py-2 pl-4 pr-3 text-slate-500 tabular-nums">{tok.number}</td>
                <td className={`px-3 py-2 font-medium ${TOKEN_TYPE_COLOR[tok.type]}`}>
                  {tok.value}
                </td>
                <td className="px-3 py-2 font-sans text-slate-300">{tok.type}</td>
                <td className="px-3 py-2 text-right text-slate-400 tabular-nums">{tok.line}</td>
                <td className="py-2 pl-3 pr-4 text-right text-slate-500 tabular-nums">
                  {tok.column}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-slate-800 px-4 py-2 text-xs text-slate-400">
        <span className="tabular-nums">
          Showing {filteredTokens.length} of {tokens.length} tokens
        </span>
        <span>Click any row to highlight in editor</span>
      </div>
    </div>
  );
};
