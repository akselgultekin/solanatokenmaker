import './polyfills';
import {
  PublicKey,
  SYSVAR_RENT_PUBKEY,
  SystemProgram,
  TransactionInstruction,
} from '@solana/web3.js';
import { TOKEN_2022_PROGRAM_ID } from '@solana/spl-token';

export const METADATA_PROGRAM_ID = new PublicKey(
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
);

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function truncUtf8(input: string, maxBytes: number): Uint8Array {
  const raw = encoder.encode(input.trim());
  if (raw.length <= maxBytes) return raw;
  return raw.slice(0, maxBytes);
}

function borshString(input: string, maxBytes: number): Buffer {
  const bytes = truncUtf8(input, maxBytes);
  const out = Buffer.alloc(4 + bytes.length);
  out.writeUInt32LE(bytes.length, 0);
  Buffer.from(bytes).copy(out, 4);
  return out;
}

export function deriveMetadataPda(mint: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('metadata'), METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    METADATA_PROGRAM_ID,
  );
  return pda;
}

export interface CreateMetadataV3Args {
  mint: PublicKey;
  mintAuthority: PublicKey;
  payer: PublicKey;
  updateAuthority: PublicKey;
  name: string;
  symbol: string;
  uri: string;
  isMutable?: boolean;
}

/**
 * Metaplex Token Metadata: CreateMetadataAccountV3 (instruction index 33).
 */
export function createMetadataAccountV3Instruction(
  args: CreateMetadataV3Args,
): TransactionInstruction {
  const metadata = deriveMetadataPda(args.mint);
  const nameBuf = borshString(args.name, 32);
  const symbolBuf = borshString(args.symbol, 10);
  const uriBuf = borshString(args.uri, 200);
  const feeBuf = Buffer.alloc(2);
  feeBuf.writeUInt16LE(0, 0); // sellerFeeBasisPoints = 0

  const data = Buffer.concat([
    Buffer.from([33]), // CreateMetadataAccountV3
    nameBuf,
    symbolBuf,
    uriBuf,
    feeBuf,
    Buffer.from([0]), // creators: None
    Buffer.from([0]), // collection: None
    Buffer.from([0]), // uses: None
    Buffer.from([args.isMutable === false ? 0 : 1]), // isMutable
    Buffer.from([0]), // collectionDetails: None
  ]);

  return new TransactionInstruction({
    programId: METADATA_PROGRAM_ID,
    keys: [
      { pubkey: metadata, isSigner: false, isWritable: true },
      { pubkey: args.mint, isSigner: false, isWritable: false },
      { pubkey: args.mintAuthority, isSigner: true, isWritable: false },
      { pubkey: args.payer, isSigner: true, isWritable: true },
      { pubkey: args.updateAuthority, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export interface ParsedMetaplexMetadata {
  updateAuthority: string;
  mint: string;
  name: string;
  symbol: string;
  uri: string;
  sellerFeeBasisPoints: number;
  isMutable: boolean;
}

function readBorshString(buf: Buffer, offset: number): { value: string; next: number } {
  const len = buf.readUInt32LE(offset);
  const start = offset + 4;
  const end = start + len;
  const raw = buf.subarray(start, end);
  const value = decoder.decode(raw).replace(/\0/g, '').trim();
  return { value, next: end };
}

export function parseMetaplexMetadataAccount(rawData: Uint8Array): ParsedMetaplexMetadata {
  const buf = Buffer.from(rawData);
  // Layout: key (1) + updateAuthority (32) + mint (32) + Data { name, symbol, uri, sellerFee (2), creators (Option) } + primarySale (1) + isMutable (1)
  let offset = 1;
  const updateAuthority = new PublicKey(buf.subarray(offset, offset + 32)).toBase58();
  offset += 32;
  const mint = new PublicKey(buf.subarray(offset, offset + 32)).toBase58();
  offset += 32;

  const name = readBorshString(buf, offset);
  offset = name.next;
  const symbol = readBorshString(buf, offset);
  offset = symbol.next;
  const uri = readBorshString(buf, offset);
  offset = uri.next;

  const sellerFeeBasisPoints = buf.readUInt16LE(offset);
  offset += 2;

  const hasCreators = buf[offset] === 1;
  offset += 1;
  if (hasCreators) {
    const count = buf.readUInt32LE(offset);
    offset += 4 + count * 34;
  }

  // primarySaleHappened (1 byte)
  offset += 1;
  const isMutable = buf[offset] === 1;

  return {
    updateAuthority,
    mint,
    name: name.value,
    symbol: symbol.value,
    uri: uri.value,
    sellerFeeBasisPoints,
    isMutable,
  };
}

/**
 * Metaplex Token Metadata: UpdateMetadataAccountV2 (instruction index 15).
 */
export function updateMetadataAccountV2Instruction(args: {
  mint: PublicKey;
  updateAuthority: PublicKey;
  newData?: {
    name: string;
    symbol: string;
    uri: string;
    sellerFeeBasisPoints?: number;
  };
  newUpdateAuthority?: PublicKey | null;
  isMutable?: boolean;
}): TransactionInstruction {
  const metadata = deriveMetadataPda(args.mint);
  const parts: Buffer[] = [Buffer.from([15])]; // UpdateMetadataAccountV2

  if (args.newData) {
    const feeBuf = Buffer.alloc(2);
    feeBuf.writeUInt16LE(args.newData.sellerFeeBasisPoints ?? 0, 0);
    parts.push(
      Buffer.from([1]), // Option::Some(DataV2)
      borshString(args.newData.name, 32),
      borshString(args.newData.symbol, 10),
      borshString(args.newData.uri, 200),
      feeBuf,
      Buffer.from([0]), // creators: None
      Buffer.from([0]), // collection: None
      Buffer.from([0]), // uses: None
    );
  } else {
    parts.push(Buffer.from([0])); // data: None
  }

  if (args.newUpdateAuthority !== undefined) {
    if (args.newUpdateAuthority === null) {
      parts.push(Buffer.from([1]), Buffer.alloc(32, 0));
    } else {
      parts.push(Buffer.from([1]), args.newUpdateAuthority.toBuffer());
    }
  } else {
    parts.push(Buffer.from([0])); // updateAuthority: None
  }

  parts.push(Buffer.from([0])); // primarySaleHappened: None

  if (args.isMutable !== undefined) {
    parts.push(Buffer.from([1, args.isMutable ? 1 : 0]));
  } else {
    parts.push(Buffer.from([0])); // isMutable: None
  }

  return new TransactionInstruction({
    programId: METADATA_PROGRAM_ID,
    keys: [
      { pubkey: metadata, isSigner: false, isWritable: true },
      { pubkey: args.updateAuthority, isSigner: true, isWritable: false },
    ],
    data: Buffer.concat(parts),
  });
}

// --- Token-2022 native TokenMetadata extension ---
// Byte-for-byte verified against @solana/spl-token-metadata in this project:
const T22_INIT_DISC = Buffer.from('d2e11ea258b84d8d', 'hex');
const T22_UPDATE_FIELD_DISC = Buffer.from('dde9312db5cadcc8', 'hex');
const T22_UPDATE_AUTH_DISC = Buffer.from('d7e4a6e45464567b', 'hex');

export function estimateToken2022MetadataSize(
  name: string,
  symbol: string,
  uri: string,
): number {
  const n = truncUtf8(name, 32).length;
  const s = truncUtf8(symbol, 10).length;
  const u = truncUtf8(uri, 200).length;
  // updateAuthority (32) + mint (32) + name (4+n) + symbol (4+s) + uri (4+u) + additionalMetadata vec len (4)
  return 32 + 32 + 4 + n + 4 + s + 4 + u + 4;
}

export function createToken2022MetadataInitInstruction(args: {
  mint: PublicKey;
  updateAuthority: PublicKey;
  mintAuthority: PublicKey;
  name: string;
  symbol: string;
  uri: string;
}): TransactionInstruction {
  const data = Buffer.concat([
    T22_INIT_DISC,
    borshString(args.name, 32),
    borshString(args.symbol, 10),
    borshString(args.uri, 200),
  ]);

  return new TransactionInstruction({
    programId: TOKEN_2022_PROGRAM_ID,
    keys: [
      { pubkey: args.mint, isSigner: false, isWritable: true },
      { pubkey: args.updateAuthority, isSigner: false, isWritable: false },
      { pubkey: args.mint, isSigner: false, isWritable: false },
      { pubkey: args.mintAuthority, isSigner: true, isWritable: false },
    ],
    data,
  });
}

export function createToken2022UpdateUriInstruction(args: {
  mint: PublicKey;
  updateAuthority: PublicKey;
  newUri: string;
}): TransactionInstruction {
  const data = Buffer.concat([
    T22_UPDATE_FIELD_DISC,
    Buffer.from([2]), // Field::Uri = 2
    borshString(args.newUri, 200),
  ]);

  return new TransactionInstruction({
    programId: TOKEN_2022_PROGRAM_ID,
    keys: [
      { pubkey: args.mint, isSigner: false, isWritable: true },
      { pubkey: args.updateAuthority, isSigner: true, isWritable: false },
    ],
    data,
  });
}

export function createToken2022RevokeUpdateAuthorityInstruction(args: {
  mint: PublicKey;
  updateAuthority: PublicKey;
}): TransactionInstruction {
  const data = Buffer.concat([
    T22_UPDATE_AUTH_DISC,
    Buffer.alloc(32, 0), // OptionalNonZeroPubkey::None
  ]);

  return new TransactionInstruction({
    programId: TOKEN_2022_PROGRAM_ID,
    keys: [
      { pubkey: args.mint, isSigner: false, isWritable: true },
      { pubkey: args.updateAuthority, isSigner: true, isWritable: false },
    ],
    data,
  });
}
