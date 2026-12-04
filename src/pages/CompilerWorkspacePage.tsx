import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Columns2,
  Download,
  FileCode2,
  FilePlus2,
  FolderOpen,
  GitBranch,
  Play,
  RotateCcw,
  Rows2,
  Sparkles,
  Trash2,
  Wand2,
  XCircle,
} from 'lucide-react';
import type {
  CompilationResult,
  ExampleProgram,
} from '../../shared/compilerTypes.ts';
import { CodeEditor, type CodeEditorHandle } from '../components/compiler/CodeEditor.tsx';
import { TokenTable } from '../components/compiler/TokenTable.tsx';
import { ASTViewer } from '../components/compiler/ASTViewer.tsx';
import { IntermediateCode } from '../components/compiler/IntermediateCode.tsx';
import {
  DeadCodePanel,
  PeepholeOptimizationPanel,
} from '../components/compiler/OptimizationPanel.tsx';
import { TargetCode } from '../components/compiler/TargetCode.tsx';
import { ErrorPanel } from '../components/compiler/ErrorPanel.tsx';

export type OutputTab =
  | 'tokens'
  | 'ast'
  | 'tac'
  | 'peephole'
  | 'dead_code'
  | 'target'
  | 'errors';

export interface WorkspaceFile {
  id: string;
  name: string;
  code: string;
}

interface CompilerWorkspacePageProps {
  files: WorkspaceFile[];
  activeFileId: string;
  code: string;
  examples: ExampleProgram[];
  result: CompilationResult | null;
  isCompiling: boolean;
  activeTab: OutputTab;
  onTabChange: (tab: OutputTab) => void;
  onCodeChange: (code: string) => void;
  onSelectFile: (fileId: string) => void;
  onCreateFile: (name: string) => void;
  onDeleteFile: (fileId: string) => void;
  onLoadExample: (example: ExampleProgram, autoCompile?: boolean) => void;
  onCompile: () => Promise<CompilationResult | null>;
  onReset: () => void;
}

const STAGE_TO_TAB: Record<string, OutputTab> = {
  lexical: 'tokens',
  syntax: 'ast',
  semantic: 'errors',
  intermediate: 'tac',
  peephole: 'peephole',
  dead_code: 'dead_code',
  target: 'target',
};

const DIAGNOSTIC_DEMOS: Array<{
  id: string;
  label: string;
  filename: string;
  detail: string;
  code: string;
}> = [
  {
    id: 'err-lexical',
    label: 'Lexical Error Demo',
    filename: 'error_lexical.c',
    detail: 'Invalid character & digit identifier',
    code: `int 123bad = 10 @ 2;\nreturn 123bad;`,
  },
  {
    id: 'err-syntax',
    label: 'Syntax Error Demo',
    filename: 'error_syntax.c',
    detail: 'Missing semicolon & brace',
    code: `int a, b;\na = 10\nif (a < 20) {\n    b = a + 5;\nreturn b;`,
  },
  {
    id: 'err-semantic',
    label: 'Semantic Error Demo',
    filename: 'error_semantic.c',
    detail: 'Undeclared var & division by zero',
    code: `int a;\na = 10 / 0;\nreturn undeclaredVar;`,
  },
];

export const CompilerWorkspacePage: React.FC<CompilerWorkspacePageProps> = ({
  files,
  activeFileId,
  code,
  examples,
  result,
  isCompiling,
  activeTab,
  onTabChange,
  onCodeChange,
  onSelectFile,
  onCreateFile,
  onDeleteFile,
  onLoadExample,
  onCompile,
  onReset,
}) => {
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const [dockLayout, setDockLayout] = useState<'right' | 'bottom'>('right');
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [pipelineStepIndex, setPipelineStepIndex] = useState<number | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) ?? files[0],
    [files, activeFileId],
  );

  const showToast = (kind: 'success' | 'error', message: string) => {
    setToast({ kind, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  };

  const handleCompileClick = async (targetTabOnSuccess?: OutputTab) => {
    const res = await onCompile();
    if (!res) return;
    if (!res.success) {
      onTabChange('errors');
      showToast('error', `Compilation stopped at ${res.failedPhase ?? 'analysis'} phase (${res.errors.length} error${res.errors.length === 1 ? '' : 's'}).`);
    } else {
      if (targetTabOnSuccess) {
        onTabChange(targetTabOnSuccess);
      } else if (activeTab === 'errors') {
        onTabChange('target');
      }
      showToast(
        'success',
        `Compiled in ${res.executionTimeMs}ms — ${res.optimization.reduction_percentage.toFixed(1)}% instruction reduction.`,
      );
    }
  };

  const handleRunPipeline = async () => {
    const res = await onCompile();
    if (!res) return;

    // Sequentially step through each real compiler stage reported by backend
    const stageCount = res.stages.length;
    for (let idx = 0; idx < stageCount; idx++) {
      setPipelineStepIndex(idx);
      const stage = res.stages[idx];
      if (stage.status === 'failed') {
        onTabChange('errors');
        showToast('error', `Pipeline halted at ${stage.label}.`);
        setTimeout(() => setPipelineStepIndex(null), 900);
        return;
      }
      if (stage.status === 'passed') {
        const mappedTab = STAGE_TO_TAB[stage.id];
        if (mappedTab && mappedTab !== 'errors') {
          onTabChange(mappedTab);
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 260));
    }

    setPipelineStepIndex(null);
    if (res.success) {
      onTabChange('target');
      showToast('success', 'Full 7-stage compilation pipeline completed.');
    }
  };

  const handleDownloadOutput = () => {
    if (!result) {
      showToast('error', 'Compile your program first to download output.');
      return;
    }
    const baseName = (activeFile?.name || 'program').replace(/\.[^.]+$/, '');
    const payload = JSON.stringify(result, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${baseName}_compiler_output.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('success', `Downloaded ${baseName}_compiler_output.json`);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFileName.trim();
    if (!cleaned) return;
    const finalName = cleaned.endsWith('.c') ? cleaned : `${cleaned}.c`;
    onCreateFile(finalName);
    setNewFileName('');
    setCreatingFile(false);
  };

  const lineCount = useMemo(() => code.split('\n').length, [code]);

  const tabs: Array<{ id: OutputTab; label: string; count?: number; isError?: boolean }> = [
    { id: 'tokens', label: 'Tokens', count: result?.tokens.length },
    { id: 'ast', label: 'Syntax Tree' },
    { id: 'tac', label: 'Intermediate Code', count: result?.intermediate_code.length },
    {
      id: 'peephole',
      label: 'Peephole Optimization',
      count: result?.peephole_report?.transformations.length,
    },
    {
      id: 'dead_code',
      label: 'Dead-Code Elimination',
      count: result?.dead_code_report?.eliminatedCount,
    },
    { id: 'target', label: 'Final Target Code', count: result?.target_code.length },
    {
      id: 'errors',
      label: 'Compilation Errors',
      count: result?.errors.length,
      isError: Boolean(result && result.errors.length > 0),
    },
  ];

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[680px] flex-col bg-[#0B1120]">
      {/* Top Compiler Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A] px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCompileClick()}
            disabled={isCompiling}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {isCompiling ? 'Compiling...' : 'Compile'}
          </button>

          <button
            type="button"
            onClick={handleRunPipeline}
            disabled={isCompiling || pipelineStepIndex !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-blue-500/60 hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <GitBranch className="h-3.5 w-3.5 text-blue-400" />
            Run Pipeline
          </button>

          <button
            type="button"
            onClick={() => handleCompileClick('peephole')}
            disabled={isCompiling}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/50 hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Optimize
          </button>

          <button
            type="button"
            onClick={() => editorRef.current?.formatCode()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Wand2 className="h-3.5 w-3.5 text-slate-400" />
            Format
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
            Reset
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Load Example Dropdown */}
          <select
            aria-label="Load Example Program"
            value=""
            onChange={(e) => {
              const ex = examples.find((item) => item.id === e.target.value);
              if (ex) onLoadExample(ex, true);
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
          >
            <option value="" disabled>
              Load Example...
            </option>
            {examples.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.filename})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadOutput}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
            Download Output
          </button>

          <div className="hidden lg:flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setDockLayout('right')}
              title="Side-by-side split"
              aria-label="Side-by-side split layout"
              className={`rounded p-1.5 transition-colors ${
                dockLayout === 'right' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDockLayout('bottom')}
              title="Bottom output dock"
              aria-label="Bottom output dock layout"
              className={`rounded p-1.5 transition-colors ${
                dockLayout === 'bottom' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Rows2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Sequential Pipeline Status Strip (Real Stage Feedback) */}
      {result && result.stages.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-800 bg-[#0D1424] px-4 py-1.5 text-xs">
          {result.stages.map((stage, idx) => {
            const isHighlighted = pipelineStepIndex === idx;
            return (
              <React.Fragment key={stage.id}>
                {idx > 0 && <span className="text-slate-700" aria-hidden="true">/</span>}
                <button
                  type="button"
                  onClick={() => {
                    const mapped = STAGE_TO_TAB[stage.id];
                    if (mapped) onTabChange(stage.status === 'failed' ? 'errors' : mapped);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 transition-colors whitespace-nowrap shrink-0 ${
                    isHighlighted
                      ? 'bg-blue-500/20 text-blue-200'
                      : 'hover:bg-slate-800/70'
                  }`}
                >
                  {stage.status === 'passed' && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  )}
                  {stage.status === 'failed' && (
                    <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  )}
                  {stage.status === 'skipped' && (
                    <span className="text-slate-600">—</span>
                  )}
                  <span
                    className={
                      stage.status === 'failed'
                        ? 'font-medium text-rose-300'
                        : stage.status === 'skipped'
                        ? 'text-slate-500'
                        : 'text-slate-200'
                    }
                  >
                    {stage.label}
                  </span>
                </button>
              </React.Fragment>
            );
          })}

          {toast && (
            <div
              role="status"
              className={`ml-auto inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 font-medium ${
                toast.kind === 'success' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {toast.kind === 'success' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              <span>{toast.message}</span>
            </div>
          )}
        </div>
      )}

      {/* Main 3-Pane IDE Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT PANEL: File Explorer & Example Programs */}
        <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-slate-800 bg-[#0D1424]">
          {/* Source Files */}
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <FolderOpen className="h-3.5 w-3.5 text-blue-400" />
              Source Files
            </div>
            <button
              type="button"
              onClick={() => setCreatingFile((prev) => !prev)}
              title="New source file"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          {creatingFile && (
            <form onSubmit={handleCreateSubmit} className="border-b border-slate-800 p-2.5">
              <input
                type="text"
                autoFocus
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder="sensor_loop.c"
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreatingFile(false)}
                  className="rounded px-2 py-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-500"
                >
                  Create
                </button>
              </div>
            </form>
          )}

          <div className="max-h-48 overflow-y-auto py-1.5">
            {files.map((file) => {
              const isActive = file.id === activeFile?.id;
              return (
                <div
                  key={file.id}
                  className={`group flex items-center justify-between px-3.5 py-1.5 text-xs transition-colors ${
                    isActive
                      ? 'bg-blue-500/15 text-blue-200 font-medium'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectFile(file.id)}
                    className="flex flex-1 items-center gap-2 truncate text-left font-mono"
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-blue-400/80" />
                    <span className="truncate">{file.name}</span>
                  </button>
                  {files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteFile(file.id)}
                      aria-label={`Delete ${file.name}`}
                      className="opacity-0 transition-opacity group-hover:opacity-100 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Example Programs Library */}
          <div className="mt-2 border-y border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-300">
            Example Programs
          </div>
          <div className="flex-1 overflow-y-auto py-1.5">
            {examples.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => onLoadExample(ex, true)}
                className="flex w-full flex-col gap-0.5 px-3.5 py-2 text-left transition-colors hover:bg-slate-800/50"
              >
                <span className="truncate text-xs font-medium text-slate-200">{ex.title}</span>
                <span className="truncate font-mono text-[11px] text-slate-500">
                  {ex.filename} · {ex.category}
                </span>
              </button>
            ))}

            {/* Diagnostic Error Demos */}
            <div className="mt-3 border-y border-slate-800 px-3.5 py-2 text-xs font-semibold text-rose-300/90">
              Error Diagnostic Demos
            </div>
            <div className="py-1">
              {DIAGNOSTIC_DEMOS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() =>
                    onLoadExample(
                      {
                        id: demo.id,
                        title: demo.label,
                        filename: demo.filename,
                        category: 'Arithmetic',
                        description: demo.detail,
                        expectedHighlights: [],
                        code: demo.code,
                      },
                      true,
                    )
                  }
                  className="flex w-full flex-col gap-0.5 px-3.5 py-2 text-left transition-colors hover:bg-rose-950/30"
                >
                  <span className="truncate text-xs font-medium text-rose-200/90">
                    {demo.label}
                  </span>
                  <span className="truncate text-[11px] text-slate-500">{demo.detail}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER + RIGHT/BOTTOM PANES */}
        <div
          className={`flex flex-1 min-w-0 min-h-0 ${
            dockLayout === 'right' ? 'flex-col lg:flex-row' : 'flex-col'
          }`}
        >
          {/* CENTER PANEL: Monaco Code Editor */}
          <section
            aria-label="Source Code Editor"
            className={`flex flex-col min-w-0 min-h-0 ${
              dockLayout === 'right'
                ? 'h-1/2 lg:h-full lg:w-[46%] border-b lg:border-b-0 lg:border-r border-slate-800'
                : 'h-[48%] border-b border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-4 py-2 text-xs">
              <div className="flex items-center gap-2 font-mono text-slate-200">
                <FileCode2 className="h-3.5 w-3.5 text-blue-400" />
                <span>{activeFile?.name ?? 'main.c'}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-sans text-slate-400">Embedded C-Subset</span>
              </div>

              <div className="flex items-center gap-3 text-slate-500 tabular-nums">
                <span>{lineCount} lines</span>
                <span className="hidden sm:inline">Ctrl+Enter to compile</span>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <CodeEditor
                ref={editorRef}
                value={code}
                onChange={onCodeChange}
                errors={result?.errors ?? []}
                onCompileShortcut={() => handleCompileClick()}
              />
            </div>
          </section>

          {/* RIGHT OR BOTTOM PANEL: 7-Tab Compiler Stage Output */}
          <section
            aria-label="Compiler Stage Output"
            className={`flex flex-col min-w-0 min-h-0 bg-[#101829] ${
              dockLayout === 'right' ? 'h-1/2 lg:h-full lg:flex-1' : 'flex-1'
            }`}
          >
            {/* Output Stage Tabs */}
            <div
              role="tablist"
              aria-label="Compiler Stages"
              className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-[#0D1424] px-2 pt-1.5"
            >
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onTabChange(tab.id)}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? tab.isError
                          ? 'border-rose-500 text-rose-300 bg-[#101829]'
                          : 'border-blue-500 text-white bg-[#101829]'
                        : tab.isError
                        ? 'border-transparent text-rose-400 hover:text-rose-300'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          tab.isError ? 'text-rose-400' : 'text-slate-500'
                        }`}
                      >
                        ({tab.count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Stage Content */}
            <div className="flex-1 min-h-0 overflow-hidden">
              {activeTab === 'tokens' && (
                <TokenTable
                  tokens={result?.tokens ?? []}
                  onSelectLocation={(line, col) => editorRef.current?.goToLocation(line, col)}
                />
              )}
              {activeTab === 'ast' && <ASTViewer ast={result?.ast ?? null} />}
              {activeTab === 'tac' && (
                <IntermediateCode
                  instructions={result?.intermediate_code ?? []}
                  onSelectLocation={(line, col) => editorRef.current?.goToLocation(line, col)}
                />
              )}
              {activeTab === 'peephole' && (
                <PeepholeOptimizationPanel
                  report={result?.peephole_report ?? null}
                  filterScores={result?.optimization.filter_scores ?? null}
                />
              )}
              {activeTab === 'dead_code' && (
                <DeadCodePanel
                  report={result?.dead_code_report ?? null}
                  filterScores={result?.optimization.filter_scores ?? null}
                />
              )}
              {activeTab === 'target' && (
                <TargetCode
                  report={result?.target_report ?? null}
                  filename={activeFile?.name}
                />
              )}
              {activeTab === 'errors' && (
                <ErrorPanel
                  errors={result?.errors ?? []}
                  hasCompiled={result !== null}
                  onJumpToError={(line, col) => editorRef.current?.goToLocation(line, col)}
                />
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
