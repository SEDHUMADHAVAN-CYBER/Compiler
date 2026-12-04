# EmbedCC Studio — Mini Compiler for Embedded Systems Programming

A full-stack web-based **Mini Compiler for Embedded C-Subset Programming** implementing all seven classic compiler phases—**Lexical Analysis**, **Recursive Descent Parsing & AST Construction**, **Semantic Analysis**, **Three-Address Code (TAC) Generation**, **Peephole Optimization (Rules 1–7)**, **CFG Backward Liveness Dead-Code Elimination**, and **EduMCU-16 Educational Pseudo-Assembly Target Code Generation**.

## Problem Statement

Embedded microcontrollers operate under strict flash memory, RAM, and CPU cycle budgets. Unoptimized intermediate code often carries redundant temporary copies, compile-time constant arithmetic, algebraic identity operations (`+ 0`, `* 1`, `/ 1`), costly multiplications (`* 2`), unused variables, and unreachable code after control-flow exits. This project demonstrates how systematic compiler design and data-flow optimizations eliminate wasted instructions while preserving exact program semantics.

## Objectives

1. Implement a genuine, end-to-end Embedded C-subset compiler without hardcoded outputs or `eval`/`exec`.
2. Visualize every compilation phase independently (Tokens, AST, TAC, Peephole, Dead-Code, Target Pseudo-Assembly, Diagnostics).
3. Apply semantics-preserving Peephole Optimization (Rules 1–7) and CFG Backward Liveness Dead-Code Elimination.
4. Provide quantitative optimization analytics, SQLite compilation history, curated examples, error diagnostic demos, unit tests, and deployment configurations for Vercel and Render.

## System Architecture

```
Source Code (Monaco Editor — Embedded C-Subset)
   │
   ▼  POST /api/compiler/compile
┌──────────────────────────────────────────────────────────────────────┐
│ Compiler Backend API (Express server.ts  OR  Python FastAPI backend/)│
│                                                                      │
│  1. Lexical Analyzer          (lexer.ts / lexer.py)                  │
│  2. Recursive Descent Parser  (parser.ts / parser.py + ast_nodes.py) │
│  3. Semantic Analyzer         (semantic.ts / semantic.py)            │
│  4. TAC Generator             (intermediate.ts / intermediate.py)    │
│  5. Peephole Optimizer        (peephole.ts / peephole.py)            │
│  6. Dead-Code Eliminator      (deadCode.ts / dead_code.py)           │
│  7. Target Code Generator     (targetGenerator.ts / target_generator)│
│                                                                      │
│  SQLite History Store         (storage.ts / history_service.py)      │
└──────────────────────────────────────────────────────────────────────┘
   │
   ▼  Structured JSON Pipeline Output
React 19 + TypeScript + Tailwind CSS + Monaco Editor + Recharts UI
```

## Project Folder Structure

```text
├── src/                         # React + TypeScript + Tailwind + Monaco frontend
│   ├── components/              # TopNav, CodeEditor, TokenTable, ASTViewer, TAC, Optimization, TargetCode, ErrorPanel
│   ├── pages/                   # DashboardPage, CompilerWorkspacePage, AnalyticsPage, ExamplesPage, DocumentationPage
│   └── services/compilerApi.ts  # Typed REST client
├── server/                      # Node.js Express live compiler engine & SQLite persistence
│   ├── compiler/                # lexer, parser, semantic, intermediate, peephole, deadCode, targetGenerator, pipeline
│   ├── routes/compiler.ts       # Express REST API endpoints with timeout & size guards
│   └── storage.ts               # Parameterized SQLite history store
├── backend/                     # Python FastAPI compiler backend for Render deployment
│   ├── app/
│   │   ├── main.py              # FastAPI entrypoint + CORS
│   │   ├── routes/compiler.py   # FastAPI REST endpoints
│   │   ├── compiler/            # ast_nodes.py, lexer.py, parser.py, semantic.py, intermediate.py, peephole.py, dead_code.py, target_generator.py
│   │   ├── models/schemas.py    # Pydantic validation schemas
│   │   ├── services/            # compiler_service.py, history_service.py, examples.py
│   │   └── utils/limits.py      # Compilation timeout & size limits
│   ├── tests/test_compiler.py   # Python unit tests + TAC VM semantic preservation proofs
│   ├── requirements.txt
│   └── Dockerfile
├── shared/compilerTypes.ts      # Shared TypeScript compiler contracts
├── server.ts                    # Full-stack Express + Vite server (port 3000)
├── render.yaml                  # Render blueprint for Python FastAPI backend
├── vercel.json                  # Vercel deployment configuration for frontend
└── Dockerfile                   # Full-stack Node.js container
```

## Optimization Algorithms

### Peephole Optimization (Rules 1–7)
- **Rule 1 (Redundant Assignment Removal):** Eliminates `a = a` and mirror pairs `a = b; b = a` → `a = b`.
- **Rule 2 (Constant Folding):** Evaluates compile-time constants (`t1 = 10 * 2` → `t1 = 20`) with division-by-zero and 32-bit signed overflow guards.
- **Rule 3 (Algebraic Simplification):** `a + 0` → `a`, `a - 0` → `a`, `a - a` → `0`.
- **Rule 4 (Multiplication Simplification):** `a * 1` → `a`, `a * 0` → `0`.
- **Rule 5 (Division Simplification):** `a / 1` → `a` (never transforms `/ 0`).
- **Rule 6 (Redundant Operation & Single-Use Temp Collapse):** `t1 = t2 + 0` → `t1 = t2`, and collapses single-use temporaries (`t1 = expr; x = t1` → `x = expr`).
- **Rule 7 (Strength Reduction):** `t1 = a * 2` → `t1 = a + a`.

### Dead-Code Elimination
1. **Unreachable Code Removal:** Eliminates instructions strictly after unconditional `return` or `goto` until the next reachable label.
2. **CFG Backward Liveness Analysis:** Iteratively solves `OUT[i] = ∪ IN[s]` and `IN[i] = USE[i] ∪ (OUT[i] - DEF[i])` to a fixed point and prunes pure definitions where `DEF[i] ∉ OUT[i]`.
3. **Unused Declaration Pruning:** Flags declared variables unreferenced in the final live TAC stream.

### Optimization Formula
```text
Optimization Percentage = ((Original Instructions - Optimized Instructions) / Original Instructions) * 100
```

## Local Installation & Execution

### 1. Full-Stack Node.js + Vite Workbench (Recommended for Local & Preview)
```bash
npm install
npm run dev      # Starts Express Compiler API + Vite SPA on http://localhost:3000
npm test         # Runs all 11 TypeScript compiler & TAC VM equivalence unit tests
npm run lint     # TypeScript type-check
npm run build    # Production frontend build
npm start        # Production Express server
```

### 2. Standalone Python FastAPI Backend
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run Python compiler unit tests (works with standard library `unittest` or `pytest`):
```bash
python3 -m unittest discover -s backend/tests -v
```

## REST API Documentation

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/compiler/compile` | Full 7-stage compilation, optimization metrics, and SQLite history logging |
| `POST` | `/api/compiler/lexical-analysis` | Standalone tokenization |
| `POST` | `/api/compiler/syntax-analysis` | Tokenization, recursive descent parsing, AST, and semantic checks |
| `POST` | `/api/compiler/optimize` | TAC, peephole report, dead-code report, and reduction statistics |
| `GET` | `/api/compiler/examples` | Curated Embedded C example program library |
| `GET` | `/api/compiler/history` | Aggregate dashboard metrics and recent SQLite compilation history |
| `DELETE` | `/api/compiler/history/:id` | Delete a specific compilation record |
| `GET` | `/api/compiler/health` | Service and SQLite database health check |

## Deployment Instructions (Vercel + Render)

1. **Deploy Python FastAPI Backend to Render**:
   - Connect your GitHub repository to Render and select Blueprint deployment (`render.yaml`) or Docker deployment targeting `backend/Dockerfile`.
   - Health check path: `/api/compiler/health`.
   - Set environment variable `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app`.
2. **Deploy Frontend to Vercel**:
   - Import the repository in Vercel (`vercel.json` configures Vite build and SPA routing automatically).
   - Set environment variable `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`.
