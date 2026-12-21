import { getCountry, jsonResponse, type PagesContext } from '../_lib/cf';

const ALLOWED_TOPICS = new Set([
  'general',
  'token-settings',
  'pricing',
  'bug',
]);

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse(
      { ok: false, error: 'Database binding (DB) is not configured yet.' },
      503,
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim();
  const topicRaw = String(body.topic ?? 'general').trim();
  const topic = ALLOWED_TOPICS.has(topicRaw) ? topicRaw : 'general';
  const message = String(body.message ?? '').trim();
  const country = getCountry(request);

  if (!name || name.length > 80) {
    return jsonResponse(
      { ok: false, error: 'Please enter your name (1–80 characters).' },
      400,
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    return jsonResponse(
      { ok: false, error: 'Please enter a valid email address.' },
      400,
    );
  }
  if (message.length < 10 || message.length > 2000) {
    return jsonResponse(
      {
        ok: false,
        error: 'Please enter a message between 10 and 2,000 characters.',
      },
      400,
    );
  }

  try {
    const result = await env.DB.prepare(
      `INSERT INTO contact_messages (name, email, topic, message, country, status)
       VALUES (?, ?, ?, ?, ?, 'new')`,
    )
      .bind(name, email, topic, message, country)
      .run();

    return jsonResponse(
      { ok: true, id: result.meta?.last_row_id ?? null },
      201,
    );
  } catch {
    return jsonResponse(
      { ok: false, error: 'Could not save your message. Please try again.' },
      500,
    );
  }
}
