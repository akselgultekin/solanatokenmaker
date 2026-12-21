import {
  isAdminAuthorized,
  jsonResponse,
  type PagesContext,
} from '../../../_lib/cf';

const ALLOWED_STATUS = new Set(['new', 'read', 'archived']);

export async function onRequestPatch(
  context: PagesContext<{ id: string }>,
): Promise<Response> {
  const { request, env, params } = context;

  if (!isAdminAuthorized(request, env)) {
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse(
      { ok: false, error: 'Database binding (DB) is not configured yet.' },
      503,
    );
  }

  const id = Number.parseInt(params.id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return jsonResponse({ ok: false, error: 'Invalid message id.' }, 400);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const status = String(body.status ?? '').trim();
  if (!ALLOWED_STATUS.has(status)) {
    return jsonResponse({ ok: false, error: 'Invalid status value.' }, 400);
  }

  try {
    await env.DB.prepare(
      `UPDATE contact_messages SET status = ? WHERE id = ?`,
    )
      .bind(status, id)
      .run();
    return jsonResponse({ ok: true, id, status });
  } catch {
    return jsonResponse({ ok: false, error: 'Could not update message.' }, 500);
  }
}

export async function onRequestDelete(
  context: PagesContext<{ id: string }>,
): Promise<Response> {
  const { request, env, params } = context;

  if (!isAdminAuthorized(request, env)) {
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse(
      { ok: false, error: 'Database binding (DB) is not configured yet.' },
      503,
    );
  }

  const id = Number.parseInt(params.id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return jsonResponse({ ok: false, error: 'Invalid message id.' }, 400);
  }

  try {
    await env.DB.prepare(`DELETE FROM contact_messages WHERE id = ?`)
      .bind(id)
      .run();
    return jsonResponse({ ok: true, id });
  } catch {
    return jsonResponse({ ok: false, error: 'Could not delete message.' }, 500);
  }
}
