export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta: { last_row_id?: number; changes?: number } }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB?: D1Database;
  ADMIN_TOKEN?: string;
  PINATA_JWT?: string;
  PINATA_GATEWAY?: string;
}

export interface PagesContext<P = Record<string, string>> {
  request: Request & { cf?: { country?: string } };
  env: Env;
  params: P;
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

export function getCountry(request: Request & { cf?: { country?: string } }): string {
  const raw = request.cf?.country || request.headers.get('cf-ipcountry') || 'XX';
  const cleaned = String(raw).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  return cleaned.length === 2 ? cleaned : 'XX';
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export function isAdminAuthorized(request: Request, env: Env): boolean {
  const expected = env.ADMIN_TOKEN?.trim();
  if (!expected || expected.length < 8) return false;
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return false;
  const provided = header.slice('Bearer '.length).trim();
  if (!provided) return false;
  return constantTimeEqual(provided, expected);
}

export const SERVICE_FEES = {
  spl: 0.05,
  token2022: 0.1,
} as const;
