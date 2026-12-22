import {
  getCountry,
  jsonResponse,
  SERVICE_FEES,
  type PagesContext,
} from '../_lib/cf';

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIG_RE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse(
      { ok: false, error: 'Database binding (DB) is not configured yet.' },
      503,
    );
  }

  const url = new URL(request.url);
  const wallet = (url.searchParams.get('wallet') ?? '').trim();
  const networkParam = (url.searchParams.get('network') ?? '').trim();

  if (!BASE58_RE.test(wallet)) {
    return jsonResponse(
      { ok: false, error: 'Valid Solana wallet address is required.' },
      400,
    );
  }

  try {
    const query =
      networkParam === 'mainnet' || networkParam === 'devnet'
        ? env.DB.prepare(
            `SELECT id, mint_address, tx_signature, wallet_address, token_name, token_symbol,
                    program, fee_sol, network, metadata_uri, status, created_at
             FROM deployments
             WHERE wallet_address = ? AND network = ?
             ORDER BY created_at DESC, id DESC
             LIMIT 50`,
          ).bind(wallet, networkParam)
        : env.DB.prepare(
            `SELECT id, mint_address, tx_signature, wallet_address, token_name, token_symbol,
                    program, fee_sol, network, metadata_uri, status, created_at
             FROM deployments
             WHERE wallet_address = ?
             ORDER BY created_at DESC, id DESC
             LIMIT 50`,
          ).bind(wallet);

    const res = await query.all();
    return jsonResponse({ ok: true, deployments: res.results });
  } catch {
    return jsonResponse(
      { ok: false, error: 'Could not load deployments.' },
      500,
    );
  }
}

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

  const mintAddress = String(body.mintAddress ?? '').trim();
  const txSignature = String(body.txSignature ?? '').trim();
  const walletAddress = String(body.walletAddress ?? '').trim();
  const tokenName = String(body.tokenName ?? '').trim().slice(0, 64);
  const tokenSymbol = String(body.tokenSymbol ?? '').trim().slice(0, 16);
  const program = body.program === 'token2022' ? 'token2022' : 'spl';
  const network = body.network === 'mainnet' ? 'mainnet' : 'devnet';
  const metadataUri = String(body.metadataUri ?? '').trim().slice(0, 300);
  const statusRaw = String(body.status ?? 'confirmed');
  const status =
    statusRaw === 'pending' || statusRaw === 'failed' ? statusRaw : 'confirmed';
  const feeSol = SERVICE_FEES[program];
  const country = getCountry(request);

  if (!BASE58_RE.test(mintAddress)) {
    return jsonResponse(
      { ok: false, error: 'Valid Solana mint address is required.' },
      400,
    );
  }
  if (txSignature && !SIG_RE.test(txSignature)) {
    return jsonResponse(
      { ok: false, error: 'Invalid transaction signature format.' },
      400,
    );
  }
  if (walletAddress && !BASE58_RE.test(walletAddress)) {
    return jsonResponse(
      { ok: false, error: 'Invalid wallet address format.' },
      400,
    );
  }
  if (!tokenName || !tokenSymbol) {
    return jsonResponse(
      { ok: false, error: 'Token name and symbol are required.' },
      400,
    );
  }

  try {
    const result = await env.DB.prepare(
      `INSERT INTO deployments
        (mint_address, tx_signature, wallet_address, token_name, token_symbol, program, fee_sol, network, country, metadata_uri, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        mintAddress,
        txSignature,
        walletAddress,
        tokenName,
        tokenSymbol,
        program,
        feeSol,
        network,
        country,
        metadataUri,
        status,
      )
      .run();

    return jsonResponse(
      { ok: true, id: result.meta?.last_row_id ?? null, feeSol, country },
      201,
    );
  } catch {
    return jsonResponse(
      { ok: false, error: 'Could not record deployment.' },
      500,
    );
  }
}
