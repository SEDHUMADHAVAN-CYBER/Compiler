import { useCallback, useEffect, useState } from 'react';
import type {
  CompilationHistoryEntry,
  CompilationResult,
  DashboardStats,
  ExampleProgram,
} from '../shared/compilerTypes.ts';
import {
  clearAllHistory,
  compileProgram,
  deleteHistoryItem,
  fetchDashboardStats,
  fetchExamples,
} from './services/compilerApi.ts';
import { TopNav, type AppPage } from './components/TopNav.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import {
  CompilerWorkspacePage,
  type OutputTab,
  type WorkspaceFile,
} from './pages/CompilerWorkspacePage.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { ExamplesPage } from './pages/ExamplesPage.tsx';
import { DocumentationPage } from './pages/DocumentationPage.tsx';

const DEFAULT_STARTER_CODE = `int raw, scaled, offset, debugTemp;
raw = 128;
offset = 4 * 8;
debugTemp = raw + 0;
scaled = raw * 2 + offset / 1;

if (scaled > 255) {
    scaled = 255;
}

return scaled;`;

const INITIAL_FILES: WorkspaceFile[] = [
  {
    id: 'file-main',
    name: 'adc_calibration.c',
    code: DEFAULT_STARTER_CODE,
  },
  {
    id: 'file-scratch',
    name: 'scratchpad.c',
    code: `int a, b, c;
a = 10;
b = 20;
c = a + b * 2;
return c;`,
  },
];

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('compiler');
  const [files, setFiles] = useState<WorkspaceFile[]>(INITIAL_FILES);
  const [activeFileId, setActiveFileId] = useState<string>(INITIAL_FILES[0].id);
  const [examples, setExamples] = useState<ExampleProgram[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState<boolean>(true);
  const [result, setResult] = useState<CompilationResult | null>(null);
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<OutputTab>('peephole');

  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0];

  const refreshHistory = useCallback(async () => {
    try {
      const data = await fetchDashboardStats(30);
      setStats(data);
    } catch (err) {
      console.error('Failed to fetch dashboard stats:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const executeCompile = useCallback(
    async (sourceOverride?: string, titleOverride?: string, saveHistory = true) => {
      const src = sourceOverride ?? activeFile?.code ?? '';
      const title = titleOverride ?? activeFile?.name ?? 'main.c';
      setIsCompiling(true);
      try {
        const res = await compileProgram(src, title, saveHistory);
        setResult(res);
        if (saveHistory) {
          refreshHistory();
        }
        return res;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to reach compiler backend.';
        const fallback: CompilationResult = {
          success: false,
          failedPhase: 'system',
          executionTimeMs: 0,
          tokens: [],
          ast: null,
          intermediate_code: [],
          peephole_optimized_code: [],
          peephole_report: null,
          dead_code_eliminated_code: [],
          dead_code_report: null,
          target_code: [],
          target_report: null,
          optimization: {
            original_instructions: 0,
            peephole_instructions: 0,
            optimized_instructions: 0,
            instructions_removed: 0,
            peephole_removed: 0,
            dead_code_removed: 0,
            reduction_percentage: 0,
            techniques_applied: [],
            filter_scores: {
              overall_score: 0,
              peephole_filter_score: 0,
              dead_code_filter_score: 0,
              register_efficiency_score: 0,
              code_compactness_score: 0,
              grade: 'Baseline',
            },
          },
          stages: [],
          errors: [
            {
              type: 'SystemError',
              phase: 'system',
              description: message,
              line: 1,
              column: 1,
              suggestion: 'Ensure the backend server is running on port 3000.',
            },
          ],
        };
        setResult(fallback);
        setActiveTab('errors');
        return fallback;
      } finally {
        setIsCompiling(false);
      }
    },
    [activeFile, refreshHistory],
  );

  // Initial load: fetch examples, history, and compile starter program so workspace opens live
  useEffect(() => {
    fetchExamples()
      .then((list) => setExamples(list))
      .catch((err) => console.error('Failed to load examples:', err));

    refreshHistory();
    executeCompile(DEFAULT_STARTER_CODE, INITIAL_FILES[0].name, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCodeChange = (nextCode: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === activeFile.id ? { ...f, code: nextCode } : f)),
    );
  };

  const handleCreateFile = (name: string) => {
    const newId = `file-${Date.now()}`;
    const starter = `int a, b;\na = 10;\nb = a + 5;\nreturn b;\n`;
    setFiles((prev) => [...prev, { id: newId, name, code: starter }]);
    setActiveFileId(newId);
  };

  const handleDeleteFile = (fileId: string) => {
    setFiles((prev) => {
      if (prev.length <= 1) return prev;
      const remaining = prev.filter((f) => f.id !== fileId);
      if (activeFileId === fileId) {
        setActiveFileId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleLoadExample = async (example: ExampleProgram, autoCompile = true) => {
    const existing = files.find((f) => f.name === example.filename);
    if (existing) {
      setFiles((prev) =>
        prev.map((f) => (f.id === existing.id ? { ...f, code: example.code } : f)),
      );
      setActiveFileId(existing.id);
    } else {
      const newId = `example-${example.id}-${Date.now()}`;
      setFiles((prev) => [...prev, { id: newId, name: example.filename, code: example.code }]);
      setActiveFileId(newId);
    }

    setActivePage('compiler');
    if (autoCompile) {
      const res = await executeCompile(example.code, example.filename, true);
      if (res && !res.success) {
        setActiveTab('errors');
      } else if (example.category === 'Dead Code') {
        setActiveTab('dead_code');
      } else if (example.category === 'Optimization') {
        setActiveTab('peephole');
      } else {
        setActiveTab('target');
      }
    }
  };

  const handleReset = () => {
    handleCodeChange(DEFAULT_STARTER_CODE);
    executeCompile(DEFAULT_STARTER_CODE, activeFile.name, false);
  };

  const handleReopenHistory = async (entry: CompilationHistoryEntry) => {
    const newId = `history-${entry.id}-${Date.now()}`;
    setFiles((prev) => [...prev, { id: newId, name: entry.title, code: entry.sourceCode }]);
    setActiveFileId(newId);
    setActivePage('compiler');
    const res = await executeCompile(entry.sourceCode, entry.title, false);
    if (res && !res.success) {
      setActiveTab('errors');
    } else {
      setActiveTab('peephole');
    }
  };

  const handleDeleteHistory = async (id: number) => {
    try {
      await deleteHistoryItem(id);
      await refreshHistory();
    } catch (err) {
      console.error('Failed to delete history entry:', err);
    }
  };

  const handleClearHistory = async () => {
    try {
      await clearAllHistory();
      await refreshHistory();
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <TopNav
        activePage={activePage}
        onNavigate={(page) => {
          setActivePage(page);
          if (page === 'dashboard' || page === 'analytics') {
            refreshHistory();
          }
        }}
        onQuickCompile={() => {
          executeCompile().then((res) => {
            if (res && !res.success) setActiveTab('errors');
          });
        }}
        isCompiling={isCompiling}
      />

      <main>
        {activePage === 'dashboard' && (
          <DashboardPage
            stats={stats}
            loading={statsLoading}
            onNavigate={setActivePage}
            onReopenHistory={handleReopenHistory}
            onDeleteHistory={handleDeleteHistory}
            onClearHistory={handleClearHistory}
          />
        )}

        {activePage === 'compiler' && (
          <CompilerWorkspacePage
            files={files}
            activeFileId={activeFile.id}
            code={activeFile.code}
            examples={examples}
            result={result}
            isCompiling={isCompiling}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onCodeChange={handleCodeChange}
            onSelectFile={setActiveFileId}
            onCreateFile={handleCreateFile}
            onDeleteFile={handleDeleteFile}
            onLoadExample={handleLoadExample}
            onCompile={() => executeCompile()}
            onReset={handleReset}
          />
        )}

        {activePage === 'analytics' && (
          <AnalyticsPage
            result={result}
            stats={stats}
            onOpenCompiler={() => setActivePage('compiler')}
          />
        )}

        {activePage === 'examples' && (
          <ExamplesPage
            examples={examples}
            onLoadAndCompile={(ex) => handleLoadExample(ex, true)}
          />
        )}

        {activePage === 'docs' && (
          <DocumentationPage onOpenCompiler={() => setActivePage('compiler')} />
        )}
      </main>
    </div>
  );
}
