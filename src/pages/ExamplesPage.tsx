import React, { useMemo, useState } from 'react';
import { ArrowRight, Play, Search } from 'lucide-react';
import type { ExampleProgram } from '../../shared/compilerTypes.ts';

interface ExamplesPageProps {
  examples: ExampleProgram[];
  onLoadAndCompile: (example: ExampleProgram) => void;
}

const CATEGORIES = [
  'All',
  'Arithmetic',
  'Optimization',
  'Dead Code',
  'Control Flow',
  'Embedded Systems',
] as const;

export const ExamplesPage: React.FC<ExamplesPageProps> = ({
  examples,
  onLoadAndCompile,
}) => {
  const [category, setCategory] = useState<string>('All');
  const [query, setQuery] = useState<string>('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return examples.filter((ex) => {
      if (category !== 'All' && ex.category !== category) return false;
      if (
        q &&
        !ex.title.toLowerCase().includes(q) &&
        !ex.description.toLowerCase().includes(q) &&
        !ex.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [examples, category, query]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-6 py-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Embedded C Example Library
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Ready-to-compile Embedded C-subset programs demonstrating lexical analysis, Three-Address
            Code lowering, peephole optimization rules, dead-code elimination, and control-flow loops.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search examples..."
            aria-label="Search example programs"
            className="w-full rounded-lg border border-slate-800 bg-[#11192B] py-2 pl-9 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Interactive Category Filter Controls */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#11192B] p-1 w-fit border border-slate-800">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Examples Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#11192B] p-10 text-center">
          <p className="text-sm font-medium text-slate-300">No matching examples</p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search query or switching to All categories.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filtered.map((ex) => (
            <article
              key={ex.id}
              className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#11192B] p-6"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-medium text-blue-400">{ex.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500">{ex.filename}</span>
                </div>

                <h2 className="mt-2 font-display text-lg font-semibold text-white">
                  {ex.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {ex.description}
                </p>

                <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-[#0B1120] p-4 font-mono text-xs leading-6 text-slate-200">
                  {ex.code}
                </pre>

                {ex.expectedHighlights.length > 0 && (
                  <ul className="mt-4 space-y-1 text-xs text-slate-400">
                    {ex.expectedHighlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-6 flex items-center justify-end border-t border-slate-800/80 pt-4">
                <button
                  type="button"
                  onClick={() => onLoadAndCompile(ex)}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Open & Compile
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
