/** Byte sizes for Anchor / Borsh-serialized Rust types. */

const PRIMITIVE_SIZES: Record<string, number> = {
  // booleans
  bool: 1,

  // unsigned integers
  u8: 1,
  u16: 2,
  u32: 4,
  u64: 8,
  u128: 16,

  // signed integers
  i8: 1,
  i16: 2,
  i32: 4,
  i64: 8,
  i128: 16,

  // floats
  f32: 4,
  f64: 8,

  // Solana / Anchor types
  Pubkey: 32,
  COption: 4, // COption discriminant only — inner size added separately
};

/** Anchor adds an 8-byte discriminator to every account. */
export const ANCHOR_DISCRIMINATOR_SIZE = 8;

/** Solana account header overhead (128 bytes) included in rent calculation. */
export const ACCOUNT_HEADER_SIZE = 128;

/**
 * Lamports per byte for rent-exempt storage.
 * Formula: ~3,480 lamports/byte/year × 2 years = 6,960 lamports/byte.
 */
const LAMPORTS_PER_BYTE_RENT_EXEMPT = 6_960;

const LAMPORTS_PER_SOL = 1_000_000_000;

export interface SizeResult {
  /** Total data bytes (including 8-byte discriminator). */
  dataSize: number;
  /** Minimum lamports for rent exemption. */
  rentLamports: number;
  /** Rent in SOL. */
  rentSol: number;
}

export function computeRent(dataSize: number): SizeResult {
  const rentLamports = (dataSize + ACCOUNT_HEADER_SIZE) * LAMPORTS_PER_BYTE_RENT_EXEMPT;
  return {
    dataSize,
    rentLamports,
    rentSol: rentLamports / LAMPORTS_PER_SOL,
  };
}

/**
 * Resolve the byte size of a single type expression.
 *
 * Handles:
 *  - Primitives (u8, Pubkey, etc.)
 *  - `Option<T>` → 1 + sizeof(T)
 *  - `Vec<T>` → 4 (length prefix only — element count unknown at compile time)
 *  - `String` → 4 (length prefix only)
 *  - `[T; N]` → N × sizeof(T)
 *  - `Box<T>` → sizeof(T)
 *  - User-defined structs looked up from `knownStructs`
 *
 * Returns `undefined` when size can't be determined.
 */
export function resolveTypeSize(
  typeExpr: string,
  knownStructs: Map<string, number>,
): number | undefined {
  const t = typeExpr.trim();

  // Primitives
  if (PRIMITIVE_SIZES[t] !== undefined) {
    return PRIMITIVE_SIZES[t];
  }

  // String — only the 4-byte Borsh length prefix is fixed
  if (t === "String") {
    return 4;
  }

  // Option<T> → 1 byte discriminant + sizeof(T)
  const optionMatch = t.match(/^Option\s*<\s*(.+)\s*>$/);
  if (optionMatch) {
    const inner = resolveTypeSize(optionMatch[1], knownStructs);
    return inner !== undefined ? 1 + inner : undefined;
  }

  // Vec<T> → 4 byte length prefix (elements unknown)
  if (/^Vec\s*</.test(t)) {
    return 4;
  }

  // Box<T> → sizeof(T)
  const boxMatch = t.match(/^Box\s*<\s*(.+)\s*>$/);
  if (boxMatch) {
    return resolveTypeSize(boxMatch[1], knownStructs);
  }

  // Fixed-size array [T; N]
  const arrayMatch = t.match(/^\[\s*(.+?)\s*;\s*(\d+)\s*\]$/);
  if (arrayMatch) {
    const inner = resolveTypeSize(arrayMatch[1], knownStructs);
    const count = parseInt(arrayMatch[2], 10);
    return inner !== undefined ? inner * count : undefined;
  }

  // Known user-defined struct
  if (knownStructs.has(t)) {
    return knownStructs.get(t);
  }

  return undefined;
}
