import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Check } from 'lucide-react';
import type { ASTNode } from '../../../shared/compilerTypes.ts';

interface ASTViewerProps {
  ast: ASTNode | null;
}

interface TreeNodeProps {
  label?: string;
  node: ASTNode;
  depth: number;
  defaultExpanded: boolean;
}

function getNodeSummary(node: ASTNode): string {
  const parts: string[] = [];
  if (node.isConst) parts.push('const');
  if (node.dataType) parts.push(node.dataType);
  if (node.name) parts.push(`"${node.name}"`);
  if (node.callee) parts.push(`${node.callee}()`);
  if (node.operator) parts.push(`op: ${node.operator}`);
  if (node.value !== undefined) parts.push(`val: ${node.value}`);
  if (node.arraySize !== undefined) parts.push(`size: ${node.arraySize}`);
  return parts.join(' · ');
}

function getChildEntries(node: ASTNode): Array<{ label: string; child: ASTNode }> {
  const entries: Array<{ label: string; child: ASTNode }> = [];
  if (node.body) {
    node.body.forEach((child, idx) => entries.push({ label: `body[${idx}]`, child }));
  }
  if (node.declarations) {
    node.declarations.forEach((child, idx) => entries.push({ label: `decl[${idx}]`, child }));
  }
  if (node.init) entries.push({ label: 'init', child: node.init });
  if (node.condition) entries.push({ label: 'condition', child: node.condition });
  if (node.test) entries.push({ label: 'test', child: node.test });
  if (node.update) entries.push({ label: 'update', child: node.update });
  if (node.consequent) entries.push({ label: 'consequent', child: node.consequent });
  if (node.alternate) entries.push({ label: 'alternate', child: node.alternate });
  if (node.expression) entries.push({ label: 'expression', child: node.expression });
  if (node.left) entries.push({ label: 'left', child: node.left });
  if (node.right) entries.push({ label: 'right', child: node.right });
  if (node.operand) entries.push({ label: 'operand', child: node.operand });
  if (node.argument) entries.push({ label: 'argument', child: node.argument });
  if (node.index) entries.push({ label: 'index', child: node.index });
  if (node.arguments) {
    node.arguments.forEach((child, idx) => entries.push({ label: `arg[${idx}]`, child }));
  }
  return entries;
}

const ASTTreeNode: React.FC<TreeNodeProps> = ({ label, node, depth, defaultExpanded }) => {
  const children = getChildEntries(node);
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  const summary = getNodeSummary(node);
  const hasChildren = children.length > 0;

  return (
    <div>
      <div
        className="flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors hover:bg-slate-800/60"
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Collapse node' : 'Expand node'}
            className="text-slate-400 hover:text-slate-200"
          >
            {expanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="inline-block w-3.5" />
        )}

        {label && <span className="font-mono text-slate-500">{label}:</span>}
        <span className="font-mono font-semibold text-blue-400">{node.type}</span>
        {summary && <span className="font-mono text-emerald-300/90">{summary}</span>}
        {node.line !== undefined && (
          <span className="ml-auto font-mono text-[11px] text-slate-500 tabular-nums">
            L{node.line}
          </span>
        )}
      </div>

      {hasChildren && expanded && (
        <div>
          {children.map((entry, idx) => (
            <ASTTreeNode
              key={`${entry.label}-${idx}`}
              label={entry.label}
              node={entry.child}
              depth={depth + 1}
              defaultExpanded={defaultExpanded}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const ASTViewer: React.FC<ASTViewerProps> = ({ ast }) => {
  const [mode, setMode] = useState<'tree' | 'json'>('tree');
  const [treeKey, setTreeKey] = useState<number>(0);
  const [defaultExpanded, setDefaultExpanded] = useState<boolean>(true);
  const [copied, setCopied] = useState(false);

  if (!ast) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No Abstract Syntax Tree available</p>
        <p className="mt-1 text-xs text-slate-500">
          Resolve any lexical or syntax errors and compile to inspect the parsed AST.
        </p>
      </div>
    );
  }

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(ast, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
        <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setMode('tree')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'tree' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Interactive Tree
          </button>
          <button
            type="button"
            onClick={() => setMode('json')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'json' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Raw JSON
          </button>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'tree' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDefaultExpanded(true);
                  setTreeKey((k) => k + 1);
                }}
                className="rounded-md border border-slate-800 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={() => {
                  setDefaultExpanded(false);
                  setTreeKey((k) => k + 1);
                }}
                className="rounded-md border border-slate-800 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Collapse
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy JSON'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3">
        {mode === 'tree' ? (
          <ASTTreeNode
            key={treeKey}
            node={ast}
            depth={0}
            defaultExpanded={defaultExpanded}
          />
        ) : (
          <pre className="font-mono text-xs leading-relaxed text-slate-300">
            {JSON.stringify(ast, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
};
