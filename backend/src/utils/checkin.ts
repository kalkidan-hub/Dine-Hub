import crypto from 'crypto';

// Confusion-resistant: no 0/O, 1/I/L
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomString(len: number): string {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

/**
 * Per-order pickup code. Customers show this to staff when they don't
 * know their table number. 4 chars — collisions among a few dozen
 * concurrent orders are negligible.
 */
export function generateCheckInCode(): string {
  return randomString(4);
}

/**
 * Restaurant-level dine-in presence code. Displayed on table tents /
 * entrance signage. Customers must enter it to place a dine-in order.
 * Restaurants rotate it when they suspect it's been shared.
 *
 * Format: XXXX-XXXX (8 chars, grouped). ~31^8 ≈ 850B combinations.
 * Comparison is case-insensitive and ignores the hyphen so customers
 * can type "abcd1234" and still match "ABCD-1234".
 */
export function generateDineInCode(): string {
  return `${randomString(4)}-${randomString(4)}`;
}

/** Normalize user input for constant-time comparison against stored code. */
export function normalizeDineInCode(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

export function verifyDineInCode(stored: string, supplied: string): boolean {
  const a = Buffer.from(normalizeDineInCode(stored));
  const b = Buffer.from(normalizeDineInCode(supplied));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
