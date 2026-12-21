import {
  isAdminAuthorized,
  jsonResponse,
  type PagesContext,
} from '../../_lib/cf';

interface CountRow {
  total: number;
}

interface RevenueRow {
  network: string;
  count: number;
  revenue_sol: number;
}

interface CountryRow {
  country: string;
  count: number;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!isAdminAuthorized(request, env)) {
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse(
      { ok: false, error: 'Database binding (DB) is not configured yet.' },
      503,
    );
  }

  try {
    const [deploymentsRes, messagesRes, revenueRes, unreadRes, countriesRes] =
      await Promise.all([
        env.DB.prepare(
          `SELECT id, mint_address, tx_signature, wallet_address, token_name, token_symbol,
                  program, fee_sol, network, country, metadata_uri, status, created_at
           FROM deployments
           ORDER BY created_at DESC, id DESC
           LIMIT 100`,
        ).all(),
        env.DB.prepare(
          `SELECT id, name, email, topic, message, country, status, created_at
           FROM contact_messages
           ORDER BY created_at DESC, id DESC
           LIMIT 100`,
        ).all(),
        env.DB.prepare(
          `SELECT network, COUNT(*) AS count, COALESCE(SUM(fee_sol), 0) AS revenue_sol
           FROM deployments
           WHERE status = 'confirmed'
           GROUP BY network`,
        ).all<RevenueRow>(),
        env.DB.prepare(
          `SELECT COUNT(*) AS total FROM contact_messages WHERE status = 'new'`,
        ).first<CountRow>(),
        env.DB.prepare(
          `SELECT country, COUNT(*) AS count
           FROM deployments
           GROUP BY country
           ORDER BY count DESC
           LIMIT 10`,
        ).all<CountryRow>(),
      ]);

    const revenue = {
      mainnetCount: 0,
      mainnetSol: 0,
      devnetCount: 0,
      devnetSol: 0,
      totalDeploys: 0,
    };

    for (const row of revenueRes.results) {
      if (row.network === 'mainnet') {
        revenue.mainnetCount = Number(row.count) || 0;
        revenue.mainnetSol = Number(row.revenue_sol) || 0;
      } else {
        revenue.devnetCount = Number(row.count) || 0;
        revenue.devnetSol = Number(row.revenue_sol) || 0;
      }
      revenue.totalDeploys += Number(row.count) || 0;
    }

    return jsonResponse({
      ok: true,
      summary: {
        ...revenue,
        unreadMessages: Number(unreadRes?.total) || 0,
        totalMessages: messagesRes.results.length,
        topCountries: countriesRes.results,
      },
      deployments: deploymentsRes.results,
      messages: messagesRes.results,
    });
  } catch {
    return jsonResponse(
      { ok: false, error: 'Failed to load admin overview data.' },
      500,
    );
  }
}
