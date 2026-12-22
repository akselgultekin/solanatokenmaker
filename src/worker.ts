import type { Env } from '../functions/_lib/cf';
import { onRequestPost as contactPost } from '../functions/api/contact';
import {
  onRequestGet as deploymentsGet,
  onRequestPost as deploymentsPost,
} from '../functions/api/deployments';
import { onRequestPost as uploadPost } from '../functions/api/upload';
import { onRequestGet as adminOverviewGet } from '../functions/api/admin/overview';
import {
  onRequestPatch as adminMessagePatch,
  onRequestDelete as adminMessageDelete,
} from '../functions/api/admin/messages/[id]';

interface WorkerEnv extends Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(
    request: Request & { cf?: { country?: string } },
    env: WorkerEnv,
  ): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (pathname === '/api/contact' && method === 'POST') {
      return contactPost({ request, env, params: {} });
    }
    if (pathname === '/api/deployments') {
      if (method === 'GET') return deploymentsGet({ request, env, params: {} });
      if (method === 'POST') return deploymentsPost({ request, env, params: {} });
    }
    if (pathname === '/api/upload' && method === 'POST') {
      return uploadPost({ request, env, params: {} });
    }
    if (pathname === '/api/admin/overview' && method === 'GET') {
      return adminOverviewGet({ request, env, params: {} });
    }

    const msgMatch = pathname.match(/^\/api\/admin\/messages\/(\d+)$/);
    if (msgMatch) {
      const id = msgMatch[1];
      if (method === 'PATCH') {
        return adminMessagePatch({ request, env, params: { id } });
      }
      if (method === 'DELETE') {
        return adminMessageDelete({ request, env, params: { id } });
      }
    }

    if (pathname.startsWith('/api/')) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Endpoint not found.' }),
        {
          status: 404,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        },
      );
    }

    return env.ASSETS.fetch(request);
  },
};
