import {
  fetchLiveFeeEstimate,
  getWalletState,
  onWalletChange,
  type SolanaNetwork,
} from '../lib/wallet';

// Progressive enhancement for /create-token/:
// 1. Live Solana RPC fee & account rent estimation (Devnet / Mainnet)
// 2. Pinata IPFS logo + metadata upload via POST /api/upload

const quoteBtn = document.querySelector<HTMLButtonElement>('#fetch-live-quote');
const quoteOutput = document.querySelector<HTMLElement>('#live-quote-output');
const uploadBtn = document.querySelector<HTMLButtonElement>('#upload-ipfs-btn');
const uploadStatus = document.querySelector<HTMLElement>('#ipfs-upload-status');
const networkSelect = document.querySelector<HTMLSelectElement>('#network');
const metadataUriInput = document.querySelector<HTMLInputElement>('#metadataUri');
const logoInput = document.querySelector<HTMLInputElement>('#logo');

const getSelectedProgram = (): 'spl' | 'token2022' => {
  const checked = document.querySelector<HTMLInputElement>('input[name="program"]:checked');
  return checked?.value === 'token2022' ? 'token2022' : 'spl';
};

const getSelectedNetwork = (): SolanaNetwork => {
  return networkSelect?.value === 'mainnet' ? 'mainnet' : 'devnet';
};

const formatSol = (value: number) => `${value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')} SOL`;

const refreshQuote = async () => {
  if (!quoteOutput) return;
  const network = getSelectedNetwork();
  const program = getSelectedProgram();
  const wallet = getWalletState();

  quoteOutput.textContent = `Fetching live ${network} RPC estimate...`;
  if (quoteBtn) quoteBtn.disabled = true;

  try {
    const est = await fetchLiveFeeEstimate(network, program, wallet?.address ?? null);
    const totalLine = `${formatSol(est.totalEstimatedSol)} est. total`;
    const balanceLine =
      est.walletBalanceSol !== null
        ? ` · Balance: ${est.walletBalanceSol.toFixed(4)} SOL`
        : '';
    quoteOutput.textContent =
      `Service: ${est.serviceFeeSol.toFixed(2)} SOL · ` +
      `Network tx: ${formatSol(est.networkFeeSol)} · ` +
      `Mint + ATA rent: ${formatSol(est.mintRentSol + est.ataRentSol)} · ` +
      `${totalLine}${balanceLine}`;

    const totalEl = document.querySelector<HTMLElement>('[data-price-expression]');
    if (totalEl) totalEl.textContent = totalLine;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'RPC unavailable.';
    quoteOutput.textContent = `Could not fetch live ${network} estimate: ${msg}`;
  } finally {
    if (quoteBtn) quoteBtn.disabled = false;
  }
};

quoteBtn?.addEventListener('click', refreshQuote);
networkSelect?.addEventListener('change', () => {
  if (quoteOutput && quoteOutput.textContent) refreshQuote();
});
document.querySelectorAll<HTMLInputElement>('input[name="program"]').forEach((input) => {
  input.addEventListener('change', () => {
    if (quoteOutput && quoteOutput.textContent) refreshQuote();
  });
});

onWalletChange((state) => {
  if (state && quoteOutput && quoteOutput.textContent) {
    refreshQuote();
  }
});

uploadBtn?.addEventListener('click', async () => {
  if (!uploadStatus) return;
  const name =
    (document.querySelector<HTMLInputElement>('#name')?.value || '').trim();
  const symbol =
    (document.querySelector<HTMLInputElement>('#symbol')?.value || '').trim();
  const description =
    (document.querySelector<HTMLTextAreaElement>('#description')?.value || '').trim();
  const website =
    (document.querySelector<HTMLInputElement>('#website')?.value || '').trim();

  if (!name || !symbol) {
    uploadStatus.textContent = 'Enter token name and symbol before uploading to IPFS.';
    return;
  }

  const metadata: Record<string, unknown> = {
    name,
    symbol,
    description,
    external_url: website || undefined,
    image: '',
  };

  const formData = new FormData();
  formData.append('metadata', JSON.stringify(metadata));
  const file = logoInput?.files?.[0];
  if (file) {
    formData.append('image', file);
  }

  uploadBtn.disabled = true;
  uploadStatus.textContent = 'Uploading to Pinata (IPFS)...';
  try {
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      metadataUri?: string;
      ipfsUri?: string;
    };
    if (!res.ok || !data.ok || !data.metadataUri) {
      uploadStatus.textContent =
        data.error ||
        'Pinata upload requires PINATA_JWT on Cloudflare Pages.';
      return;
    }
    if (metadataUriInput) {
      metadataUriInput.value = data.metadataUri;
      metadataUriInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    uploadStatus.textContent = `Pinned! Metadata URI saved (${data.ipfsUri || data.metadataUri}).`;
  } catch {
    uploadStatus.textContent =
      'Local preview mode: /api/upload works once deployed to Cloudflare Pages with PINATA_JWT.';
  } finally {
    uploadBtn.disabled = false;
  }
});

export {};
