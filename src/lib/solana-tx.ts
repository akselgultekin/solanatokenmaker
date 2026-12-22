import { Buffer } from 'buffer';
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import {
  AuthorityType,
  MINT_SIZE,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createBurnInstruction,
  createFreezeAccountInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  createSetAuthorityInstruction,
  createThawAccountInstruction,
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
} from '@solana/spl-token';
import {
  getWalletState,
  rpcEndpoint,
  type SolanaNetwork,
  type SolanaWalletProvider,
} from './wallet';

// Ensure Buffer is defined globally for @solana/web3.js inside browsers.
if (typeof globalThis !== 'undefined' && !('Buffer' in globalThis)) {
  (globalThis as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

export interface CreateTokenParams {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  name: string;
  symbol: string;
  supply: string;
  decimals: number;
  revokeMint: boolean;
  revokeFreeze: boolean;
  recipientAddress?: string | null;
  metadataUri?: string;
}

export interface CreateTokenResult {
  mintAddress: string;
  txSignature: string;
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  feeChargedSol: number;
}

function getProgramId(program: 'spl' | 'token2022'): PublicKey {
  return program === 'token2022' ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
}

function getTreasuryAddress(): string {
  return (import.meta.env.PUBLIC_TREASURY_WALLET as string | undefined)?.trim() || '';
}

function parseSupplyToRawUnits(amountText: string, decimals: number): bigint {
  const cleaned = amountText.replace(/,/g, '').trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error('Supply must be a positive number.');
  }
  const [whole, frac = ''] = cleaned.split('.');
  if (frac.length > decimals) {
    throw new Error(`Supply has more decimal places than ${decimals}.`);
  }
  const paddedFrac = frac.padEnd(decimals, '0');
  const raw = BigInt(`${whole}${paddedFrac}`);
  if (raw <= 0n) {
    throw new Error('Supply must be greater than zero.');
  }
  const maxU64 = (1n << 64n) - 1n;
  if (raw > maxU64) {
    throw new Error('Supply exceeds Solana u64 maximum limit.');
  }
  return raw;
}

function requireWallet(): { payer: PublicKey; provider: SolanaWalletProvider; address: string } {
  const state = getWalletState();
  if (!state) {
    throw new Error('Please connect your Solana wallet first.');
  }
  return {
    payer: new PublicKey(state.address),
    provider: state.provider,
    address: state.address,
  };
}

async function signSendAndConfirm(
  connection: Connection,
  tx: Transaction,
  payer: PublicKey,
  provider: SolanaWalletProvider,
  extraSigners: Keypair[] = [],
): Promise<string> {
  // Use 'finalized' blockhash so all RPC nodes behind public load balancers recognize it
  // and the user has more time to approve in Phantom without "Blockhash not found".
  const latest = await connection.getLatestBlockhash('finalized');
  tx.feePayer = payer;
  tx.recentBlockhash = latest.blockhash;

  if (extraSigners.length > 0) {
    tx.partialSign(...extraSigners);
  }

  let signature: string;
  if (typeof provider.signAndSendTransaction === 'function') {
    const res = await provider.signAndSendTransaction(tx);
    signature = res.signature;
  } else if (typeof provider.signTransaction === 'function') {
    const signed = await provider.signTransaction(tx);
    signature = await connection.sendRawTransaction(signed.serialize(), {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 3,
    });
  } else {
    throw new Error('Connected wallet does not support transaction signing.');
  }

  await connection.confirmTransaction(
    {
      signature,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    },
    'confirmed',
  );

  return signature;
}

export async function createTokenOnChain(
  params: CreateTokenParams,
): Promise<CreateTokenResult> {
  const { payer, provider, address } = requireWallet();
  const connection = new Connection(rpcEndpoint(params.network), 'confirmed');
  const programId = getProgramId(params.program);
  const decimals = Math.max(0, Math.min(9, Math.floor(params.decimals)));
  const rawSupply = parseSupplyToRawUnits(params.supply, decimals);

  const treasuryRaw = getTreasuryAddress();
  if (params.network === 'mainnet' && !treasuryRaw) {
    throw new Error(
      'Mainnet service fee wallet (PUBLIC_TREASURY_WALLET) is not configured yet. Use Devnet for testing.',
    );
  }

  const recipient = params.recipientAddress?.trim()
    ? new PublicKey(params.recipientAddress.trim())
    : payer;

  const mintKeypair = Keypair.generate();
  const rentLamports = await getMinimumBalanceForRentExemptMint(connection);
  const ata = getAssociatedTokenAddressSync(
    mintKeypair.publicKey,
    recipient,
    false,
    programId,
  );

  const tx = new Transaction();
  tx.add(
    SystemProgram.createAccount({
      fromPubkey: payer,
      newAccountPubkey: mintKeypair.publicKey,
      space: MINT_SIZE,
      lamports: rentLamports,
      programId,
    }),
    createInitializeMintInstruction(
      mintKeypair.publicKey,
      decimals,
      payer,
      params.revokeFreeze ? null : payer,
      programId,
    ),
    createAssociatedTokenAccountInstruction(payer, ata, recipient, mintKeypair.publicKey, programId),
    createMintToInstruction(mintKeypair.publicKey, ata, payer, rawSupply, [], programId),
  );

  if (params.revokeMint) {
    tx.add(
      createSetAuthorityInstruction(
        mintKeypair.publicKey,
        payer,
        AuthorityType.MintTokens,
        null,
        [],
        programId,
      ),
    );
  }

  let feeChargedSol = 0;
  if (treasuryRaw) {
    feeChargedSol = params.program === 'token2022' ? 0.1 : 0.05;
    tx.add(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: new PublicKey(treasuryRaw),
        lamports: Math.round(feeChargedSol * LAMPORTS_PER_SOL),
      }),
    );
  }

  const txSignature = await signSendAndConfirm(connection, tx, payer, provider, [
    mintKeypair,
  ]);
  const mintAddress = mintKeypair.publicKey.toBase58();

  // Record deployment in Cloudflare D1 so it appears immediately in /admin/
  try {
    await fetch('/api/deployments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mintAddress,
        txSignature,
        walletAddress: address,
        tokenName: params.name,
        tokenSymbol: params.symbol,
        program: params.program,
        network: params.network,
        metadataUri: params.metadataUri || '',
        status: 'confirmed',
      }),
    });
  } catch {
    // Non-fatal: token already exists on-chain
  }

  return {
    mintAddress,
    txSignature,
    network: params.network,
    program: params.program,
    feeChargedSol,
  };
}

export async function mintMoreTokensOnChain(opts: {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  mintAddress: string;
  decimals: number;
  amount: string;
  recipientAddress?: string;
}): Promise<string> {
  const { payer, provider } = requireWallet();
  const connection = new Connection(rpcEndpoint(opts.network), 'confirmed');
  const programId = getProgramId(opts.program);
  const mint = new PublicKey(opts.mintAddress);
  const recipient = opts.recipientAddress?.trim()
    ? new PublicKey(opts.recipientAddress.trim())
    : payer;
  const rawAmount = parseSupplyToRawUnits(opts.amount, opts.decimals);
  const ata = getAssociatedTokenAddressSync(mint, recipient, false, programId);

  const tx = new Transaction();
  const existingAta = await connection.getAccountInfo(ata);
  if (!existingAta) {
    tx.add(createAssociatedTokenAccountInstruction(payer, ata, recipient, mint, programId));
  }
  tx.add(createMintToInstruction(mint, ata, payer, rawAmount, [], programId));

  return signSendAndConfirm(connection, tx, payer, provider);
}

export async function revokeAuthorityOnChain(opts: {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  mintAddress: string;
  authorityType: 'mint' | 'freeze';
}): Promise<string> {
  const { payer, provider } = requireWallet();
  const connection = new Connection(rpcEndpoint(opts.network), 'confirmed');
  const programId = getProgramId(opts.program);
  const mint = new PublicKey(opts.mintAddress);
  const type =
    opts.authorityType === 'mint'
      ? AuthorityType.MintTokens
      : AuthorityType.FreezeAccount;

  const tx = new Transaction().add(
    createSetAuthorityInstruction(mint, payer, type, null, [], programId),
  );
  return signSendAndConfirm(connection, tx, payer, provider);
}

export async function burnTokensOnChain(opts: {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  mintAddress: string;
  decimals: number;
  amount: string;
}): Promise<string> {
  const { payer, provider } = requireWallet();
  const connection = new Connection(rpcEndpoint(opts.network), 'confirmed');
  const programId = getProgramId(opts.program);
  const mint = new PublicKey(opts.mintAddress);
  const rawAmount = parseSupplyToRawUnits(opts.amount, opts.decimals);
  const ata = getAssociatedTokenAddressSync(mint, payer, false, programId);

  const tx = new Transaction().add(
    createBurnInstruction(ata, mint, payer, rawAmount, [], programId),
  );
  return signSendAndConfirm(connection, tx, payer, provider);
}

export async function setAccountFreezeOnChain(opts: {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  mintAddress: string;
  targetTokenAccount: string;
  freeze: boolean;
}): Promise<string> {
  const { payer, provider } = requireWallet();
  const connection = new Connection(rpcEndpoint(opts.network), 'confirmed');
  const programId = getProgramId(opts.program);
  const mint = new PublicKey(opts.mintAddress);
  const target = new PublicKey(opts.targetTokenAccount);

  const tx = new Transaction().add(
    opts.freeze
      ? createFreezeAccountInstruction(target, mint, payer, [], programId)
      : createThawAccountInstruction(target, mint, payer, [], programId),
  );
  return signSendAndConfirm(connection, tx, payer, provider);
}

export function explorerTxUrl(signature: string, network: SolanaNetwork): string {
  const base = ['https:', '', 'explorer.solana.com', 'tx', encodeURIComponent(signature)].join('/');
  return network === 'devnet' ? `${base}?cluster=devnet` : base;
}

export function explorerAddressUrl(address: string, network: SolanaNetwork): string {
  const base = ['https:', '', 'explorer.solana.com', 'address', encodeURIComponent(address)].join('/');
  return network === 'devnet' ? `${base}?cluster=devnet` : base;
}
