import React from 'react';
import { Play, Terminal } from 'lucide-react';

export type AppPage = 'dashboard' | 'compiler' | 'analytics' | 'examples' | 'docs';

interface TopNavProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onQuickCompile?: () => void;
  isCompiling?: boolean;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'compiler', label: 'Compiler' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'examples', label: 'Examples' },
  { id: 'docs', label: 'Documentation' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activePage,
  onNavigate,
  onQuickCompile,
  isCompiling,
}) => {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-800/90 bg-[#0B1120]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-8 px-5">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="font-display text-base font-bold tracking-tight text-slate-100 transition-colors hover:text-blue-400 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          EmbedCC Studio
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {activePage === 'compiler' && onQuickCompile ? (
            <button
              type="button"
              onClick={onQuickCompile}
              disabled={isCompiling}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {isCompiling ? 'Compiling...' : 'Compile'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('compiler')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Terminal className="h-3.5 w-3.5" />
              Open Compiler
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <div className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-slate-800/80 bg-[#0B1120] px-4 py-2">
        {NAV_ITEMS.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                isActive ? 'text-blue-400' : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
