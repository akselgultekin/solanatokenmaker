import { jsonResponse, type PagesContext } from '../_lib/cf';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const PINATA_HOST = 'api.pinata.cloud';
const DEFAULT_GATEWAY = 'gateway.pinata.cloud';

function pinataEndpoint(path: string): string {
  return ['https:', '', PINATA_HOST, path].join('/');
}

function gatewayUrl(gatewayHost: string, cid: string): string {
  const cleanHost = gatewayHost.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return ['https:', '', cleanHost, 'ipfs', cid].join('/');
}

interface PinataResponse {
  IpfsHash?: string;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!env.PINATA_JWT) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Pinata storage is not configured yet. Set PINATA_JWT in Cloudflare Pages environment variables.',
      },
      503,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ ok: false, error: 'Expected multipart form data.' }, 400);
  }

  const metadataRaw = String(form.get('metadata') ?? '').trim();
  if (!metadataRaw) {
    return jsonResponse(
      { ok: false, error: 'Token metadata JSON payload is required.' },
      400,
    );
  }

  let metadata: Record<string, unknown>;
  try {
    metadata = JSON.parse(metadataRaw) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Metadata must be valid JSON.' }, 400);
  }

  const name = String(metadata.name ?? '').trim();
  const symbol = String(metadata.symbol ?? '').trim();
  if (!name || !symbol) {
    return jsonResponse(
      { ok: false, error: 'Metadata requires both name and symbol.' },
      400,
    );
  }

  const gatewayHost = env.PINATA_GATEWAY?.trim() || DEFAULT_GATEWAY;
  let imageCid: string | null = null;
  let imageUri = typeof metadata.image === 'string' ? metadata.image : '';

  const maybeImage = form.get('image');
  if (maybeImage instanceof File && maybeImage.size > 0) {
    if (!ALLOWED_MIME.has(maybeImage.type)) {
      return jsonResponse(
        { ok: false, error: 'Logo must be a PNG, JPEG, or WebP image.' },
        400,
      );
    }
    if (maybeImage.size > MAX_IMAGE_BYTES) {
      return jsonResponse(
        { ok: false, error: 'Logo image must be 2 MB or smaller.' },
        400,
      );
    }

    const pinForm = new FormData();
    pinForm.append('file', maybeImage, maybeImage.name || `${symbol.toLowerCase()}-logo`);
    pinForm.append(
      'pinataMetadata',
      JSON.stringify({ name: `${symbol}-logo` }),
    );

    const imgRes = await fetch(pinataEndpoint('pinning/pinFileToIPFS'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.PINATA_JWT}` },
      body: pinForm,
    });

    if (!imgRes.ok) {
      return jsonResponse(
        { ok: false, error: 'Pinata rejected the logo upload.' },
        502,
      );
    }

    const imgJson = (await imgRes.json()) as PinataResponse;
    if (!imgJson.IpfsHash) {
      return jsonResponse(
        { ok: false, error: 'Pinata did not return an image CID.' },
        502,
      );
    }

    imageCid = imgJson.IpfsHash;
    imageUri = gatewayUrl(gatewayHost, imageCid);
    metadata.image = imageUri;
  }

  const metaRes = await fetch(pinataEndpoint('pinning/pinJSONToIPFS'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PINATA_JWT}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      pinataMetadata: { name: `${symbol}-metadata.json` },
      pinataContent: metadata,
    }),
  });

  if (!metaRes.ok) {
    return jsonResponse(
      { ok: false, error: 'Pinata rejected the metadata JSON upload.' },
      502,
    );
  }

  const metaJson = (await metaRes.json()) as PinataResponse;
  if (!metaJson.IpfsHash) {
    return jsonResponse(
      { ok: false, error: 'Pinata did not return a metadata CID.' },
      502,
    );
  }

  const metadataCid = metaJson.IpfsHash;
  const metadataUri = gatewayUrl(gatewayHost, metadataCid);

  return jsonResponse(
    {
      ok: true,
      imageCid,
      imageUri,
      metadataCid,
      metadataUri,
      ipfsUri: `ipfs://${metadataCid}`,
    },
    201,
  );
}
