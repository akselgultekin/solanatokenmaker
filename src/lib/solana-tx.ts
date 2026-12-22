import './polyfills';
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
  ExtensionType,
  LENGTH_SIZE,
  MINT_SIZE,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  TYPE_SIZE,
  createAssociatedTokenAccountInstruction,
  createBurnInstruction,
  createFreezeAccountInstruction,
  createInitializeMetadataPointerInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  createSetAuthorityInstruction,
  createThawAccountInstruction,
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
  getMintLen,
} from '@solana/spl-token';
import {
  createMetadataAccountV3Instruction,
  createToken2022MetadataInitInstruction,
  createToken2022RevokeUpdateAuthorityInstruction,
  createToken2022UpdateUriInstruction,
  deriveMetadataPda,
  estimateToken2022MetadataSize,
  parseMetaplexMetadataAccount,
  updateMetadataAccountV2Instruction,
} from './metadata-tx';
import {
  getWalletState,
  rpcEndpoint,
  type SolanaNetwork,
  type SolanaWalletProvider,
} from './wallet';


import { calculateServiceFee } from './pricing';

export interface CreateTokenParams {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  name: string;
  symbol: string;
  supply: string;
  decimals: number;
  revokeMint: boolean;
  revokeFreeze: boolean;
  revokeMetadataUpdate?: boolean;
  extensionCount?: number;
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

function formatWalletError(err: unknown, network: SolanaNetwork): Error {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  if (raw.toLowerCase().includes('unexpected error')) {
    return new Error(
      `Wallet rejected or failed to simulate the transaction on ${network}. ` +
      `Make sure Phantom is set to Solana ${network === 'devnet' ? 'Devnet (Developer Settings -> Testnet Mode)' : 'Mainnet'}, ` +
      `and has enough SOL for rent + fees.`,
    );
  }
  return new Error(raw);
}

async function signSendAndConfirm(
  connection: Connection,
  tx: Transaction,
  payer: PublicKey,
  provider: SolanaWalletProvider,
  network: SolanaNetwork,
  extraSigners: Keypair[] = [],
  minRequiredLamports = 5_000_000,
): Promise<string> {
  const balance = await connection.getBalance(payer, 'confirmed');
  if (balance < minRequiredLamports) {
    const haveSol = (balance / LAMPORTS_PER_SOL).toFixed(4);
    const needSol = (minRequiredLamports / LAMPORTS_PER_SOL).toFixed(4);
    throw new Error(
      network === 'devnet'
        ? `Insufficient Devnet SOL (${haveSol} SOL found, ~${needSol} SOL needed). Get free test SOL from faucet.solana.com (select devnet).`
        : `Insufficient SOL balance (${haveSol} SOL found, ~${needSol} SOL needed).`,
    );
  }

  // 'finalized' blockhash ensures all load-balanced RPC nodes recognize it immediately.
  const latest = await connection.getLatestBlockhash('finalized');
  tx.feePayer = payer;
  tx.recentBlockhash = latest.blockhash;

  if (extraSigners.length > 0) {
    tx.partialSign(...extraSigners);
  }

  let signature: string;
  try {
    // Prefer signTransaction + sendRawTransaction so real RPC errors surface
    // instead of Phantom's opaque "Unexpected error" on partialSign+signAndSendTransaction.
    if (typeof provider.signTransaction === 'function') {
      const signed = await provider.signTransaction(tx);
      signature = await connection.sendRawTransaction(signed.serialize(), {
        skipPreflight: false,
        preflightCommitment: 'confirmed',
        maxRetries: 5,
      });
    } else if (typeof provider.signAndSendTransaction === 'function') {
      const res = await provider.signAndSendTransaction(tx);
      signature = res.signature;
    } else {
      throw new Error('Connected wallet does not support transaction signing.');
    }
  } catch (err) {
    throw formatWalletError(err, network);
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
  const metadataUri = (params.metadataUri || '').trim();
  const isImmutable = Boolean(params.revokeMetadataUpdate);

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
  const ata = getAssociatedTokenAddressSync(
    mintKeypair.publicKey,
    recipient,
    false,
    programId,
  );

  const tx = new Transaction();
  let rentLamports: number;

  if (params.program === 'token2022') {
    const mintLen = getMintLen([ExtensionType.MetadataPointer]);
    const metadataSize = estimateToken2022MetadataSize(
      params.name,
      params.symbol,
      metadataUri,
    );
    const totalSpaceForRent = mintLen + TYPE_SIZE + LENGTH_SIZE + metadataSize;
    rentLamports = await connection.getMinimumBalanceForRentExemption(totalSpaceForRent);

    tx.add(
      SystemProgram.createAccount({
        fromPubkey: payer,
        newAccountPubkey: mintKeypair.publicKey,
        space: mintLen,
        lamports: rentLamports,
        programId,
      }),
      createInitializeMetadataPointerInstruction(
        mintKeypair.publicKey,
        payer,
        mintKeypair.publicKey,
        programId,
      ),
      createInitializeMintInstruction(
        mintKeypair.publicKey,
        decimals,
        payer,
        params.revokeFreeze ? null : payer,
        programId,
      ),
      createToken2022MetadataInitInstruction({
        mint: mintKeypair.publicKey,
        updateAuthority: payer,
        mintAuthority: payer,
        name: params.name,
        symbol: params.symbol,
        uri: metadataUri,
      }),
    );

    if (isImmutable) {
      tx.add(
        createToken2022RevokeUpdateAuthorityInstruction({
          mint: mintKeypair.publicKey,
          updateAuthority: payer,
        }),
      );
    }
  } else {
    rentLamports = await getMinimumBalanceForRentExemptMint(connection);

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
      createMetadataAccountV3Instruction({
        mint: mintKeypair.publicKey,
        mintAuthority: payer,
        payer,
        updateAuthority: payer,
        name: params.name,
        symbol: params.symbol,
        uri: metadataUri,
        isMutable: !isImmutable,
      }),
    );
  }

  tx.add(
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
    const feeBreakdown = calculateServiceFee({
      program: params.program,
      revokeMint: params.revokeMint,
      revokeFreeze: params.revokeFreeze,
      revokeUpdate: isImmutable,
      extensionCount: params.extensionCount ?? 0,
    });
    feeChargedSol = feeBreakdown.totalServiceFeeSol;
    tx.add(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: new PublicKey(treasuryRaw),
        lamports: Math.round(feeChargedSol * LAMPORTS_PER_SOL),
      }),
    );
  }

  const metadataExtraRentEstimate = params.program === 'spl' ? 16_000_000 : 0;
  const txSignature = await signSendAndConfirm(
    connection,
    tx,
    payer,
    provider,
    params.network,
    [mintKeypair],
    rentLamports + metadataExtraRentEstimate + 3_000_000 + Math.round(feeChargedSol * LAMPORTS_PER_SOL),
  );
  const mintAddress = mintKeypair.publicKey.toBase58();

  // Record deployment in Cloudflare D1 so it appears immediately in /admin/ and /manage-token/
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
        metadataUri,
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

  return signSendAndConfirm(connection, tx, payer, provider, opts.network, [], 3_000_000);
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
  return signSendAndConfirm(connection, tx, payer, provider, opts.network, [], 3_000_000);
}

export async function updateMetadataUriOnChain(opts: {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  mintAddress: string;
  newUri: string;
}): Promise<string> {
  const { payer, provider } = requireWallet();
  const connection = new Connection(rpcEndpoint(opts.network), 'confirmed');
  const mint = new PublicKey(opts.mintAddress);
  const newUri = opts.newUri.trim();
  if (!newUri) {
    throw new Error('Please enter a valid metadata URI (IPFS or HTTPS).');
  }

  const tx = new Transaction();
  if (opts.program === 'token2022') {
    tx.add(
      createToken2022UpdateUriInstruction({
        mint,
        updateAuthority: payer,
        newUri,
      }),
    );
  } else {
    const metadataPda = deriveMetadataPda(mint);
    const info = await connection.getAccountInfo(metadataPda, 'confirmed');
    if (!info) {
      throw new Error('No Metaplex metadata account found for this SPL mint yet.');
    }
    const parsed = parseMetaplexMetadataAccount(info.data);
    tx.add(
      updateMetadataAccountV2Instruction({
        mint,
        updateAuthority: payer,
        newData: {
          name: parsed.name,
          symbol: parsed.symbol,
          uri: newUri,
          sellerFeeBasisPoints: parsed.sellerFeeBasisPoints,
        },
      }),
    );
  }

  return signSendAndConfirm(connection, tx, payer, provider, opts.network, [], 3_000_000);
}

export async function revokeUpdateAuthorityOnChain(opts: {
  network: SolanaNetwork;
  program: 'spl' | 'token2022';
  mintAddress: string;
}): Promise<string> {
  const { payer, provider } = requireWallet();
  const connection = new Connection(rpcEndpoint(opts.network), 'confirmed');
  const mint = new PublicKey(opts.mintAddress);

  const tx = new Transaction();
  if (opts.program === 'token2022') {
    tx.add(
      createToken2022RevokeUpdateAuthorityInstruction({
        mint,
        updateAuthority: payer,
      }),
    );
  } else {
    tx.add(
      updateMetadataAccountV2Instruction({
        mint,
        updateAuthority: payer,
        isMutable: false,
      }),
    );
  }

  return signSendAndConfirm(connection, tx, payer, provider, opts.network, [], 3_000_000);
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
  return signSendAndConfirm(connection, tx, payer, provider, opts.network, [], 3_000_000);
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
  return signSendAndConfirm(connection, tx, payer, provider, opts.network, [], 3_000_000);
}

export function explorerTxUrl(signature: string, network: SolanaNetwork): string {
  const base = ['https:', '', 'explorer.solana.com', 'tx', encodeURIComponent(signature)].join('/');
  return network === 'devnet' ? `${base}?cluster=devnet` : base;
}

export function explorerAddressUrl(address: string, network: SolanaNetwork): string {
  const base = ['https:', '', 'explorer.solana.com', 'address', encodeURIComponent(address)].join('/');
  return network === 'devnet' ? `${base}?cluster=devnet` : base;
}
