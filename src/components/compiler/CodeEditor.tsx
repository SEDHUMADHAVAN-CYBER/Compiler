import React, { useEffect, useImperativeHandle, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import type { CompilerError } from '../../../shared/compilerTypes.ts';

export interface CodeEditorHandle {
  goToLocation: (line: number, column: number) => void;
  formatCode: () => void;
}

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  errors: CompilerError[];
  onCompileShortcut?: () => void;
}

/**
 * Simple deterministic Embedded C code formatter for the Format toolbar action.
 */
export function formatEmbeddedC(source: string): string {
  const rawLines = source.replace(/\r\n/g, '\n').split('\n');
  const formatted: string[] = [];
  let indentLevel = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (trimmed === '') {
      if (formatted.length > 0 && formatted[formatted.length - 1] !== '') {
        formatted.push('');
      }
      continue;
    }

    if (trimmed.startsWith('}')) {
      indentLevel = Math.max(0, indentLevel - 1);
    }

    formatted.push(`${'    '.repeat(indentLevel)}${trimmed}`);

    const opens = (trimmed.match(/\{/g) || []).length;
    const closes = (trimmed.match(/\}/g) || []).length;
    if (trimmed.startsWith('}')) {
      indentLevel = Math.max(0, indentLevel + opens - Math.max(0, closes - 1));
    } else {
      indentLevel = Math.max(0, indentLevel + opens - closes);
    }
  }

  return formatted.join('\n').trim() + '\n';
}

export const CodeEditor = React.forwardRef<CodeEditorHandle, CodeEditorProps>(
  ({ value, onChange, errors, onCompileShortcut }, ref) => {
    const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
    const monacoRef = useRef<typeof Monaco | null>(null);

    useImperativeHandle(ref, () => ({
      goToLocation(line: number, column: number) {
        const editor = editorRef.current;
        if (!editor) return;
        const safeLine = Math.max(1, line);
        const safeCol = Math.max(1, column);
        editor.revealLineInCenter(safeLine);
        editor.setPosition({ lineNumber: safeLine, column: safeCol });
        editor.focus();
      },
      formatCode() {
        onChange(formatEmbeddedC(value));
      },
    }));

    const handleMount: OnMount = (editor, monaco) => {
      editorRef.current = editor;
      monacoRef.current = monaco;

      monaco.editor.defineTheme('embedcc-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
          { token: 'keyword', foreground: '60A5FA', fontStyle: 'bold' },
          { token: 'type', foreground: '38BDF8' },
          { token: 'number', foreground: 'F59E0B' },
          { token: 'string', foreground: '34D399' },
          { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
          { token: 'identifier', foreground: 'E2E8F0' },
          { token: 'delimiter', foreground: '94A3B8' },
        ],
        colors: {
          'editor.background': '#0E1525',
          'editor.foreground': '#E2E8F0',
          'editor.lineHighlightBackground': '#162036',
          'editorLineNumber.foreground': '#475569',
          'editorLineNumber.activeForeground': '#94A3B8',
          'editor.selectionBackground': '#2563EB44',
          'editorCursor.foreground': '#60A5FA',
          'editorIndentGuide.background1': '#1E293B',
        },
      });
      monaco.editor.setTheme('embedcc-dark');

      // Ctrl/Cmd + Enter compiles immediately
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
        onCompileShortcut?.();
      });
    };

    // Sync compiler diagnostics directly to Monaco squiggle markers
    useEffect(() => {
      const editor = editorRef.current;
      const monaco = monacoRef.current;
      if (!editor || !monaco) return;
      const model = editor.getModel();
      if (!model) return;

      const markers: Monaco.editor.IMarkerData[] = errors.map((err) => {
        const lineCount = model.getLineCount();
        const safeLine = Math.min(Math.max(1, err.line || 1), lineCount);
        const lineMaxCol = model.getLineMaxColumn(safeLine);
        const startCol = Math.min(Math.max(1, err.column || 1), lineMaxCol);
        return {
          severity: monaco.MarkerSeverity.Error,
          message: `[${err.type}] ${err.description} — ${err.suggestion}`,
          startLineNumber: safeLine,
          startColumn: startCol,
          endLineNumber: safeLine,
          endColumn: Math.min(startCol + 4, lineMaxCol),
        };
      });

      monaco.editor.setModelMarkers(model, 'embedcc-compiler', markers);
    }, [errors, value]);

    return (
      <div className="h-full w-full bg-[#0E1525]">
        <Editor
          height="100%"
          defaultLanguage="c"
          language="c"
          theme="embedcc-dark"
          value={value}
          onChange={(val) => onChange(val ?? '')}
          onMount={handleMount}
          loading={
            <div className="flex h-full items-center justify-center bg-[#0E1525] text-sm text-slate-400">
              Loading code editor...
            </div>
          }
          options={{
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
            fontSize: 13.5,
            lineHeight: 22,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            cursorSmoothCaretAnimation: 'on',
            padding: { top: 14, bottom: 14 },
            tabSize: 4,
            automaticLayout: true,
            renderLineHighlight: 'all',
            bracketPairColorization: { enabled: true },
            glyphMargin: true,
            folding: true,
          }}
        />
      </div>
    );
  },
);

CodeEditor.displayName = 'CodeEditor';
