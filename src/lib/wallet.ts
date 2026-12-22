// Lightweight Solana browser wallet adapter (Phantom, Solflare, Backpack)
// and live JSON-RPC fee/rent estimator with zero heavy bundle overhead.

export type SolanaNetwork = 'devnet' | 'mainnet';

export interface WalletPublicKey {
  toBase58(): string;
}

export interface SolanaWalletProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: WalletPublicKey | null;
  connect(opts?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: WalletPublicKey }>;
  disconnect(): Promise<void>;
  signTransaction?<T>(transaction: T): Promise<T>;
  signAndSendTransaction?<T>(transaction: T): Promise<{ signature: string }>;
  on?(event: string, handler: (...args: unknown[]) => void): void;
}

export interface DetectedWallet {
  id: 'phantom' | 'solflare' | 'backpack' | 'solana';
  name: string;
  provider: SolanaWalletProvider;
}

export interface ConnectedWalletState {
  address: string;
  walletName: string;
  provider: SolanaWalletProvider;
}

export interface LiveFeeEstimate {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  serviceFeeSol: number;
  networkFeeSol: number;
  mintRentSol: number;
  ataRentSol: number;
  totalEstimatedSol: number;
  walletBalanceSol: number | null;
  fetchedAt: string;
}

const LAMPORTS_PER_SOL = 1_000_000_000;
const BASE_TX_SIGNATURE_LAMPORTS = 5_000;
const MINT_ACCOUNT_BYTES = 82;
const ATA_ACCOUNT_BYTES = 165;

const RPC_HOSTS: Record<SolanaNetwork, string> = {
  devnet: 'api.devnet.solana.com',
  mainnet: 'api.mainnet-beta.solana.com',
};

export function rpcEndpoint(network: SolanaNetwork): string {
  const custom =
    network === 'mainnet'
      ? (import.meta.env.PUBLIC_SOLANA_RPC_MAINNET as string | undefined)?.trim()
      : (import.meta.env.PUBLIC_SOLANA_RPC_DEVNET as string | undefined)?.trim();
  if (custom) return custom;
  return ['https:', '', RPC_HOSTS[network]].join('/');
}

type WalletListener = (state: ConnectedWalletState | null) => void;
const listeners = new Set<WalletListener>();
let activeState: ConnectedWalletState | null = null;

export function getWalletState(): ConnectedWalletState | null {
  return activeState;
}

export function onWalletChange(listener: WalletListener): () => void {
  listeners.add(listener);
  listener(activeState);
  return () => listeners.delete(listener);
}

function setWalletState(next: ConnectedWalletState | null): void {
  activeState = next;
  listeners.forEach((fn) => fn(activeState));
}

export function shortenAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function detectWallets(): DetectedWallet[] {
  const win = window as unknown as {
    phantom?: { solana?: SolanaWalletProvider };
    solflare?: SolanaWalletProvider;
    backpack?: { solana?: SolanaWalletProvider };
    solana?: SolanaWalletProvider;
  };
  const found: DetectedWallet[] = [];

  if (win.phantom?.solana) {
    found.push({ id: 'phantom', name: 'Phantom', provider: win.phantom.solana });
  }
  if (win.solflare) {
    found.push({ id: 'solflare', name: 'Solflare', provider: win.solflare });
  }
  if (win.backpack?.solana) {
    found.push({
      id: 'backpack',
      name: 'Backpack',
      provider: win.backpack.solana,
    });
  }
  if (found.length === 0 && win.solana) {
    found.push({ id: 'solana', name: 'Solana Wallet', provider: win.solana });
  }

  return found;
}

export async function connectWallet(
  wallet: DetectedWallet,
): Promise<ConnectedWalletState> {
  const result = await wallet.provider.connect();
  const address = result?.publicKey?.toBase58?.() || wallet.provider.publicKey?.toBase58?.();
  if (!address) {
    throw new Error('Wallet connected, but no public key was returned.');
  }

  wallet.provider.on?.('disconnect', () => {
    setWalletState(null);
  });
  wallet.provider.on?.('accountChanged', (newKey: unknown) => {
    const pk = newKey as WalletPublicKey | null;
    if (pk && typeof pk.toBase58 === 'function') {
      setWalletState({
        address: pk.toBase58(),
        walletName: wallet.name,
        provider: wallet.provider,
      });
    } else {
      setWalletState(null);
    }
  });

  const state: ConnectedWalletState = {
    address,
    walletName: wallet.name,
    provider: wallet.provider,
  };
  setWalletState(state);
  return state;
}

export async function disconnectWallet(): Promise<void> {
  const current = activeState;
  setWalletState(null);
  try {
    await current?.provider.disconnect();
  } catch {
    // ignore wallet disconnect errors
  }
}

async function rpcCall<T>(
  network: SolanaNetwork,
  method: string,
  params: unknown[],
): Promise<T> {
  const res = await fetch(rpcEndpoint(network), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) {
    throw new Error(`RPC error (${res.status})`);
  }
  const payload = (await res.json()) as {
    result?: T;
    error?: { message?: string };
  };
  if (payload.error) {
    throw new Error(payload.error.message || 'RPC call failed.');
  }
  return payload.result as T;
}

export async function fetchLiveFeeEstimate(
  network: SolanaNetwork,
  program: 'spl' | 'token2022',
  walletAddress?: string | null,
): Promise<LiveFeeEstimate> {
  const [mintRentLamports, ataRentLamports, balanceRes] = await Promise.all([
    rpcCall<number>(network, 'getMinimumBalanceForRentExemption', [
      MINT_ACCOUNT_BYTES,
    ]),
    rpcCall<number>(network, 'getMinimumBalanceForRentExemption', [
      ATA_ACCOUNT_BYTES,
    ]),
    walletAddress
      ? rpcCall<{ value: number }>(network, 'getBalance', [walletAddress])
      : Promise.resolve(null),
  ]);

  const serviceFeeSol = program === 'token2022' ? 0.1 : 0.05;
  const networkFeeSol = (BASE_TX_SIGNATURE_LAMPORTS * 2) / LAMPORTS_PER_SOL;
  const mintRentSol = mintRentLamports / LAMPORTS_PER_SOL;
  const ataRentSol = ataRentLamports / LAMPORTS_PER_SOL;
  const totalEstimatedSol =
    serviceFeeSol + networkFeeSol + mintRentSol + ataRentSol;
  const walletBalanceSol = balanceRes ? balanceRes.value / LAMPORTS_PER_SOL : null;

  return {
    network,
    program,
    serviceFeeSol,
    networkFeeSol,
    mintRentSol,
    ataRentSol,
    totalEstimatedSol,
    walletBalanceSol,
    fetchedAt: new Date().toISOString(),
  };
}
