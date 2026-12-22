import {
  fetchLiveFeeEstimate,
  getWalletState,
  onWalletChange,
  type SolanaNetwork,
} from '../lib/wallet';
import {
  createTokenOnChain,
  explorerAddressUrl,
  explorerTxUrl,
} from '../lib/solana-tx';

// Live Solana studio features on /create-token/:
// 1. Live RPC fee & account rent estimation (Devnet / Mainnet)
// 2. Pinata IPFS logo + metadata upload via POST /api/upload
// 3. Real on-chain token deployment & signing with dedicated Success Screen

const quoteBtn = document.querySelector<HTMLButtonElement>('#fetch-live-quote');
const quoteOutput = document.querySelector<HTMLElement>('#live-quote-output');
const uploadBtn = document.querySelector<HTMLButtonElement>('#upload-ipfs-btn');
const uploadStatus = document.querySelector<HTMLElement>('#ipfs-upload-status');
const deployBtn = document.querySelector<HTMLButtonElement>('#deploy-onchain-btn');
const reviewDialog = document.querySelector<HTMLDialogElement>('#review-dialog');
const reviewSection = document.querySelector<HTMLElement>('#review-section');
const reviewFooter = document.querySelector<HTMLElement>('.review-dialog-footer');
const reviewStatus = document.querySelector<HTMLElement>('#review-status');
const reviewHeaderLabel = document.querySelector<HTMLElement>('.review-dialog-header .micro-label');
const successPanel = document.querySelector<HTMLElement>('#deploy-success-panel');
const networkSelect = document.querySelector<HTMLSelectElement>('#network');
const metadataUriInput = document.querySelector<HTMLInputElement>('#metadataUri');
const logoInput = document.querySelector<HTMLInputElement>('#logo');
const copyMintBtn = document.querySelector<HTMLButtonElement>('#deploy-copy-mint');
const createAnotherBtn = document.querySelector<HTMLButtonElement>('#deploy-create-another');

const getSelectedProgram = (): 'spl' | 'token2022' => {
  const checked = document.querySelector<HTMLInputElement>('input[name="program"]:checked');
  return checked?.value === 'token2022' ? 'token2022' : 'spl';
};

const getSelectedNetwork = (): SolanaNetwork => {
  return networkSelect?.value === 'mainnet' ? 'mainnet' : 'devnet';
};

const getSelectedDecimals = (): number => {
  const sel = document.querySelector<HTMLSelectElement>('#decimalsChoice')?.value;
  if (sel === 'custom') {
    return Number(document.querySelector<HTMLInputElement>('#customDecimals')?.value || 9);
  }
  return Number(sel ?? 9);
};

const formatSol = (value: number) =>
  `${value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')} SOL`;

const resetDialogToReview = () => {
  if (reviewSection) reviewSection.hidden = false;
  if (reviewFooter) reviewFooter.hidden = false;
  if (successPanel) successPanel.hidden = true;
  if (reviewHeaderLabel) reviewHeaderLabel.textContent = 'FINAL CONFIGURATION REVIEW';
  if (reviewStatus) {
    reviewStatus.textContent = '';
    reviewStatus.classList.remove('is-error');
  }
};

reviewDialog?.addEventListener('close', resetDialogToReview);
createAnotherBtn?.addEventListener('click', () => {
  resetDialogToReview();
  reviewDialog?.close();
});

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
  const name = (document.querySelector<HTMLInputElement>('#name')?.value || '').trim();
  const symbol = (document.querySelector<HTMLInputElement>('#symbol')?.value || '').trim();
  const description = (
    document.querySelector<HTMLTextAreaElement>('#description')?.value || ''
  ).trim();
  const website = (document.querySelector<HTMLInputElement>('#website')?.value || '').trim();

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
        data.error || 'Pinata upload requires PINATA_JWT on Cloudflare.';
      return;
    }
    if (metadataUriInput) {
      metadataUriInput.value = data.metadataUri;
      metadataUriInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    uploadStatus.textContent = `Pinned! Metadata URI saved (${data.ipfsUri || data.metadataUri}).`;
  } catch {
    uploadStatus.textContent = 'Could not reach /api/upload right now.';
  } finally {
    uploadBtn.disabled = false;
  }
});

let lastCreatedMint = '';
copyMintBtn?.addEventListener('click', async () => {
  if (!lastCreatedMint) return;
  try {
    await navigator.clipboard.writeText(lastCreatedMint);
    copyMintBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyMintBtn.textContent = 'Copy';
    }, 2000);
  } catch {
    copyMintBtn.textContent = 'Select address';
  }
});

deployBtn?.addEventListener('click', async () => {
  if (!reviewStatus) return;
  const wallet = getWalletState();
  if (!wallet) {
    reviewStatus.classList.remove('is-error');
    reviewStatus.textContent = 'Opening wallet selector...';
    const dialog = document.querySelector<HTMLDialogElement>('#wallet-dialog');
    if (dialog) {
      dialog.showModal();
    } else {
      reviewStatus.textContent = 'Connect Phantom, Solflare, or Backpack first.';
    }
    return;
  }

  const name = (document.querySelector<HTMLInputElement>('#name')?.value || '').trim();
  const symbol = (document.querySelector<HTMLInputElement>('#symbol')?.value || '').trim();
  const supply = (document.querySelector<HTMLInputElement>('#supply')?.value || '').trim();
  const decimals = getSelectedDecimals();
  const program = getSelectedProgram();
  const network = getSelectedNetwork();
  const revokeMint =
    document.querySelector<HTMLSelectElement>('#mintAuthority')?.value === 'revoke';
  const revokeFreeze =
    document.querySelector<HTMLSelectElement>('#freezeAuthority')?.value === 'revoke';
  const recipientMode =
    document.querySelector<HTMLSelectElement>('#recipientMode')?.value || 'wallet';
  const recipientAddress =
    recipientMode === 'custom'
      ? (document.querySelector<HTMLInputElement>('#recipientAddress')?.value || '').trim()
      : null;
  const metadataUri = (metadataUriInput?.value || '').trim();

  if (!name || !symbol || !supply) {
    reviewStatus.classList.add('is-error');
    reviewStatus.textContent = 'Please fill in token name, symbol, and initial supply.';
    return;
  }

  deployBtn.disabled = true;
  reviewStatus.classList.remove('is-error');
  reviewStatus.textContent = `Waiting for wallet approval on Solana ${network}...`;

  try {
    const result = await createTokenOnChain({
      network,
      program,
      name,
      symbol,
      supply,
      decimals,
      revokeMint,
      revokeFreeze,
      recipientAddress,
      metadataUri,
    });

    lastCreatedMint = result.mintAddress;
    const mintExplorer = explorerAddressUrl(result.mintAddress, result.network);
    const txExplorer = explorerTxUrl(result.txSignature, result.network);

    if (successPanel) {
      document.querySelector('#deploy-success-badge')!.textContent =
        result.network === 'mainnet' ? 'DEPLOYED ON MAINNET' : 'DEPLOYED ON DEVNET';
      document.querySelector('#deploy-success-subtitle')!.textContent =
        `${name} (${symbol}) has been created on Solana ${result.network}.`;
      document.querySelector('#deploy-success-mint')!.textContent = result.mintAddress;
      const txEl = document.querySelector<HTMLAnchorElement>('#deploy-success-tx')!;
      txEl.href = txExplorer;
      txEl.textContent = `${result.txSignature.slice(0, 8)}…${result.txSignature.slice(-8)} ↗`;
      document.querySelector('#deploy-success-network')!.textContent =
        result.network === 'mainnet' ? 'Mainnet' : 'Devnet (Testnet)';
      document.querySelector('#deploy-success-standard')!.textContent =
        result.program === 'token2022' ? 'Token-2022' : 'Standard SPL';
      document.querySelector('#deploy-success-supply')!.textContent = supply;
      document.querySelector<HTMLAnchorElement>('#deploy-success-manage')!.href =
        `/manage-token/?mint=${encodeURIComponent(result.mintAddress)}&network=${result.network}`;
      document.querySelector<HTMLAnchorElement>('#deploy-success-explorer')!.href = mintExplorer;

      if (reviewSection) reviewSection.hidden = true;
      if (reviewFooter) reviewFooter.hidden = true;
      if (reviewHeaderLabel) reviewHeaderLabel.textContent = 'DEPLOYMENT COMPLETE';
      reviewStatus.textContent = '';
      successPanel.hidden = false;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Transaction was cancelled or failed.';
    reviewStatus.classList.add('is-error');
    reviewStatus.textContent = `Deploy failed: ${msg}`;
  } finally {
    deployBtn.disabled = false;
  }
});

export {};
