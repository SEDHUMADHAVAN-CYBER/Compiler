import type {
  DeadCodeItem,
  DeadCodeReport,
  TACInstruction,
} from '../../shared/compilerTypes.ts';
import type { DeclaredVariable } from './intermediate.ts';

function isIdentifier(token: string | undefined): boolean {
  if (!token) return false;
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(token);
}

function getUses(inst: TACInstruction): Set<string> {
  const uses = new Set<string>();
  switch (inst.op) {
    case 'ASSIGN':
    case 'NEG':
    case 'NOT':
    case 'IF_FALSE':
    case 'IF_TRUE':
    case 'RETURN':
    case 'PARAM':
      if (isIdentifier(inst.arg1)) uses.add(inst.arg1!);
      break;
    case 'ARRAY_LOAD':
      if (isIdentifier(inst.arg1)) uses.add(inst.arg1!);
      if (isIdentifier(inst.arg2)) uses.add(inst.arg2!);
      break;
    case 'ARRAY_STORE':
      if (isIdentifier(inst.result)) uses.add(inst.result!);
      if (isIdentifier(inst.arg1)) uses.add(inst.arg1!);
      if (isIdentifier(inst.arg2)) uses.add(inst.arg2!);
      break;
    case 'CALL':
    case 'LABEL':
    case 'GOTO':
    case 'FUNC_BEGIN':
    case 'FUNC_END':
    case 'DECL':
      break;
    default:
      if (isIdentifier(inst.arg1)) uses.add(inst.arg1!);
      if (isIdentifier(inst.arg2)) uses.add(inst.arg2!);
      break;
  }
  return uses;
}

function getDef(inst: TACInstruction): string | null {
  switch (inst.op) {
    case 'LABEL':
    case 'GOTO':
    case 'IF_FALSE':
    case 'IF_TRUE':
    case 'RETURN':
    case 'PARAM':
    case 'FUNC_BEGIN':
    case 'FUNC_END':
    case 'ARRAY_STORE':
    case 'DECL':
      return null;
    default:
      return isIdentifier(inst.result) ? inst.result! : null;
  }
}

function hasEssentialEffect(inst: TACInstruction): boolean {
  return (
    Boolean(inst.hasSideEffect) ||
    inst.op === 'LABEL' ||
    inst.op === 'GOTO' ||
    inst.op === 'IF_FALSE' ||
    inst.op === 'IF_TRUE' ||
    inst.op === 'RETURN' ||
    inst.op === 'PARAM' ||
    inst.op === 'CALL' ||
    inst.op === 'FUNC_BEGIN' ||
    inst.op === 'FUNC_END' ||
    inst.op === 'ARRAY_STORE'
  );
}

/**
 * Dead-Code Elimination Engine using Control-Flow Reachability and
 * Iterative Backward Data-Flow Liveness Analysis.
 *
 * Identifies and eliminates:
 *  1. Unreachable statements following unconditional `return` or `goto`.
 *  2. Assignments and pure computations whose defined variable is never live on any outgoing CFG path.
 *  3. Declared variables that are never read or used in any live instruction.
 */
export function runDeadCodeElimination(
  inputInstructions: TACInstruction[],
  declaredVariables: DeclaredVariable[] = [],
): DeadCodeReport {
  const originalInstructions = inputInstructions.map((inst) => ({ ...inst }));
  const deadInstructions: DeadCodeItem[] = [];

  // Phase 1: Unreachable code elimination (strictly after RETURN or GOTO until next LABEL / FUNC_END)
  const reachable: TACInstruction[] = [];
  let unreachableMode = false;

  for (const inst of originalInstructions) {
    if (inst.op === 'LABEL' || inst.op === 'FUNC_BEGIN' || inst.op === 'FUNC_END') {
      unreachableMode = false;
      reachable.push(inst);
      continue;
    }

    if (unreachableMode) {
      deadInstructions.push({
        instructionId: inst.id,
        text: inst.text,
        sourceLine: inst.sourceLine,
        reason: 'Unreachable statement following unconditional control transfer (return/goto).',
        category: 'unreachable',
      });
      continue;
    }

    reachable.push(inst);

    if (inst.op === 'RETURN' || inst.op === 'GOTO') {
      unreachableMode = true;
    }
  }

  // Determine whether the program has an explicit return or side-effecting sink
  const hasExplicitReturn = reachable.some((i) => i.op === 'RETURN');

  // Phase 2: Iterative Backward Liveness Analysis over Control-Flow Graph (CFG)
  let working = reachable.map((inst) => ({ ...inst }));
  let eliminatedInPass = true;
  let pass = 0;
  const MAX_PASSES = 15;

  while (eliminatedInPass && pass < MAX_PASSES) {
    eliminatedInPass = false;
    pass++;

    const n = working.length;
    if (n === 0) break;

    const labelIndex = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      if (working[i].op === 'LABEL' && working[i].label) {
        labelIndex.set(working[i].label!, i);
      }
    }

    // Build CFG successors per instruction
    const succ: number[][] = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) {
      const inst = working[i];
      if (inst.op === 'RETURN' || inst.op === 'FUNC_END') {
        succ[i] = [];
      } else if (inst.op === 'GOTO') {
        const target = inst.label ? labelIndex.get(inst.label) : undefined;
        if (target !== undefined) succ[i].push(target);
      } else if (inst.op === 'IF_FALSE' || inst.op === 'IF_TRUE') {
        if (i + 1 < n) succ[i].push(i + 1);
        const target = inst.label ? labelIndex.get(inst.label) : undefined;
        if (target !== undefined) succ[i].push(target);
      } else {
        if (i + 1 < n) succ[i].push(i + 1);
      }
    }

    const liveIn: Array<Set<string>> = Array.from({ length: n }, () => new Set<string>());
    const liveOut: Array<Set<string>> = Array.from({ length: n }, () => new Set<string>());

    // If a top-level snippet has no explicit return statement, treat non-temporary user
    // variables assigned in the snippet as live at the exit node so programs like
    // `int a, b, c; a = 10; b = 20; c = a + b * 2;` preserve their computed output while
    // still removing overwritten dead stores and dead temporaries.
    const exitLiveVars = new Set<string>();
    if (!hasExplicitReturn) {
      for (const inst of working) {
        const def = getDef(inst);
        if (def && !/^t\d+$/.test(def)) {
          exitLiveVars.add(def);
        }
      }
    }

    // Solve data-flow equations to fixed point:
    //   OUT[i] = union of IN[s] for s in succ[i] (or exitLiveVars if exit node without return)
    //   IN[i]  = USE[i] union (OUT[i] - DEF[i])
    let dfChanged = true;
    let dfIter = 0;
    while (dfChanged && dfIter < 100) {
      dfChanged = false;
      dfIter++;

      for (let i = n - 1; i >= 0; i--) {
        const newOut = new Set<string>();
        if (succ[i].length === 0 && !hasExplicitReturn) {
          for (const v of exitLiveVars) newOut.add(v);
        } else {
          for (const s of succ[i]) {
            for (const v of liveIn[s]) newOut.add(v);
          }
        }

        const uses = getUses(working[i]);
        const def = getDef(working[i]);
        const newIn = new Set<string>(uses);
        for (const v of newOut) {
          if (v !== def) newIn.add(v);
        }

        if (
          newOut.size !== liveOut[i].size ||
          newIn.size !== liveIn[i].size ||
          [...newOut].some((v) => !liveOut[i].has(v)) ||
          [...newIn].some((v) => !liveIn[i].has(v))
        ) {
          liveOut[i] = newOut;
          liveIn[i] = newIn;
          dfChanged = true;
        }
      }
    }

    // Remove pure instructions whose defined variable is NOT live immediately after
    const kept: TACInstruction[] = [];
    for (let i = 0; i < n; i++) {
      const inst = working[i];
      const def = getDef(inst);

      if (!hasEssentialEffect(inst) && def && !liveOut[i].has(def)) {
        deadInstructions.push({
          instructionId: inst.id,
          text: inst.text,
          sourceLine: inst.sourceLine,
          reason: `Assigned value of "${def}" is never read along any reachable execution path.`,
          category: 'dead_assignment',
        });
        eliminatedInPass = true;
        continue;
      }

      kept.push(inst);
    }

    working = kept;
  }

  // Phase 3: Remove unreferenced labels (labels that no GOTO / IF_FALSE / IF_TRUE jumps to)
  const referencedLabels = new Set<string>();
  for (const inst of working) {
    if (
      (inst.op === 'GOTO' || inst.op === 'IF_FALSE' || inst.op === 'IF_TRUE') &&
      inst.label
    ) {
      referencedLabels.add(inst.label);
    }
  }
  const finalLive: TACInstruction[] = [];
  for (const inst of working) {
    if (inst.op === 'LABEL' && inst.label && !referencedLabels.has(inst.label)) {
      deadInstructions.push({
        instructionId: inst.id,
        text: inst.text,
        sourceLine: inst.sourceLine,
        reason: `Label "${inst.label}" is never targeted by any branch or jump.`,
        category: 'unreachable',
      });
      continue;
    }
    finalLive.push(inst);
  }

  const reindexedLive = finalLive.map((inst, idx) => ({ ...inst, id: idx + 1 }));

  // Phase 4: Identify declared variables never referenced in live instructions
  const liveVarRefs = new Set<string>();
  for (const inst of reindexedLive) {
    const def = getDef(inst);
    if (def) liveVarRefs.add(def);
    for (const u of getUses(inst)) liveVarRefs.add(u);
    if (inst.op === 'ARRAY_STORE' && inst.result) liveVarRefs.add(inst.result);
  }

  const unusedVariables: string[] = [];
  const usedDeclarations: DeclaredVariable[] = [];
  for (const decl of declaredVariables) {
    if (!liveVarRefs.has(decl.name)) {
      unusedVariables.push(decl.name);
      deadInstructions.push({
        instructionId: 0,
        text: `${decl.isConst ? 'const ' : ''}${decl.dataType} ${decl.name};`,
        sourceLine: decl.line,
        reason: `Declared variable "${decl.name}" is never used in any live computation.`,
        category: 'unused_declaration',
      });
    } else {
      usedDeclarations.push(decl);
    }
  }

  // Build readable optimized Embedded C-style preview reflecting eliminated variables & dead statements
  const previewLines: string[] = [];
  const groupedByType = new Map<string, string[]>();
  for (const d of usedDeclarations) {
    const key = `${d.isConst ? 'const ' : ''}${d.dataType}`;
    const list = groupedByType.get(key) ?? [];
    list.push(d.arraySize !== undefined ? `${d.name}[${d.arraySize}]` : d.name);
    groupedByType.set(key, list);
  }
  for (const [typeKey, names] of groupedByType.entries()) {
    previewLines.push(`${typeKey} ${names.join(', ')};`);
  }
  if (previewLines.length > 0 && reindexedLive.length > 0) {
    previewLines.push('');
  }
  for (const inst of reindexedLive) {
    if (inst.op === 'LABEL' || inst.op === 'FUNC_BEGIN' || inst.op === 'FUNC_END') {
      previewLines.push(inst.text);
    } else {
      previewLines.push(`${inst.text};`);
    }
  }

  return {
    originalInstructions,
    liveInstructions: reindexedLive,
    deadInstructions,
    unusedVariables,
    eliminatedCount: originalInstructions.length - reindexedLive.length,
    instructionsBefore: originalInstructions.length,
    instructionsAfter: reindexedLive.length,
    optimizedSourcePreview: previewLines.join('\n'),
  };
}
