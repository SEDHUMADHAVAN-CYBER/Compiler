import type {
  CompilationResult,
  DashboardStats,
  ExampleProgram,
} from '../../shared/compilerTypes.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok && !('errors' in data)) {
    throw new Error(data.message || `API request failed with status ${response.status}`);
  }
  return data as T;
}

export async function compileProgram(
  sourceCode: string,
  title?: string,
  saveHistory = true,
): Promise<CompilationResult> {
  return requestJson<CompilationResult>('/api/compiler/compile', {
    method: 'POST',
    body: JSON.stringify({
      source_code: sourceCode,
      title,
      save_history: saveHistory,
    }),
  });
}

export async function optimizeProgram(sourceCode: string): Promise<CompilationResult> {
  return compileProgram(sourceCode, undefined, true);
}

export async function fetchExamples(): Promise<ExampleProgram[]> {
  const data = await requestJson<{ count: number; examples: ExampleProgram[] }>(
    '/api/compiler/examples',
  );
  return data.examples ?? [];
}

export async function fetchDashboardStats(limit = 30): Promise<DashboardStats> {
  return requestJson<DashboardStats>(`/api/compiler/history?limit=${limit}`);
}

export async function deleteHistoryItem(id: number): Promise<{ success: boolean }> {
  return requestJson<{ success: boolean }>(`/api/compiler/history/${id}`, {
    method: 'DELETE',
  });
}

export async function clearAllHistory(): Promise<{ success: boolean; clearedCount: number }> {
  return requestJson<{ success: boolean; clearedCount: number }>('/api/compiler/history', {
    method: 'DELETE',
  });
}

export async function fetchHealth(): Promise<{
  status: string;
  service: string;
  targetArchitecture: string;
  database: string;
}> {
  return requestJson('/api/compiler/health');
}
