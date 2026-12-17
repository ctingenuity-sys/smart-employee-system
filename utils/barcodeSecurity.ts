import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebaseData';

export const DEFAULT_BARCODE_PASSCODE = '65421';
const HASH_SALT = 'al-jedaani-rad-qr-v1:';
const SESSION_STORAGE_KEY = 'rad_barcode_unlocked_sig';

export interface BarcodeSecurityConfig {
  enabled: boolean;
  passcodeHash: string;
  updatedAt?: any;
  updatedBy?: string;
}

/**
 * Pure-JS SHA-256 implementation so passcode verification works identically
 * over both HTTPS and local hospital HTTP networks (where crypto.subtle may be undefined).
 */
function sha256Hex(asciiInput: string): string {
  const utf8Bytes = new TextEncoder().encode(asciiInput);

  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = utf8Bytes.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  const bytes = Array.from(utf8Bytes);
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) {
    bytes.push(0);
  }

  for (let i = 0; i < bytes.length; i++) {
    const j = bytes[i];
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength | 0;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }

  return result;
}

export function hashBarcodePasscode(rawCode: string): string {
  return sha256Hex(`${HASH_SALT}${rawCode.trim()}`);
}

export function getDefaultBarcodeSecurityConfig(): BarcodeSecurityConfig {
  return {
    enabled: true,
    passcodeHash: hashBarcodePasscode(DEFAULT_BARCODE_PASSCODE),
  };
}

export async function fetchBarcodeSecurityConfig(): Promise<BarcodeSecurityConfig> {
  const fallback = getDefaultBarcodeSecurityConfig();
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'barcode_access'));
    if (snap.exists()) {
      const data = snap.data() || {};
      const enabled = data.enabled !== false;
      const passcodeHash =
        typeof data.passcodeHash === 'string' && data.passcodeHash.length >= 32
          ? data.passcodeHash
          : fallback.passcodeHash;
      return {
        enabled,
        passcodeHash,
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
      };
    }
  } catch (err) {
    console.warn('Barcode security config fetch fallback:', err);
  }
  return fallback;
}

export async function saveBarcodeSecurityConfig(params: {
  enabled: boolean;
  newPasscode?: string;
  currentPasscodeHash?: string;
  updatedBy?: string;
}): Promise<BarcodeSecurityConfig> {
  const { enabled, newPasscode, currentPasscodeHash, updatedBy } = params;
  const trimmed = (newPasscode || '').trim();
  const nextHash = trimmed
    ? hashBarcodePasscode(trimmed)
    : currentPasscodeHash || hashBarcodePasscode(DEFAULT_BARCODE_PASSCODE);

  const payload: BarcodeSecurityConfig = {
    enabled,
    passcodeHash: nextHash,
    updatedAt: Timestamp.now(),
    updatedBy: updatedBy || '',
  };

  await setDoc(doc(db, 'system_settings', 'barcode_access'), payload, { merge: true });
  return payload;
}

export function verifyBarcodePasscode(
  inputCode: string,
  config: BarcodeSecurityConfig
): boolean {
  if (!config.enabled) return true;
  const trimmed = inputCode.trim();
  if (!trimmed) return false;
  return hashBarcodePasscode(trimmed) === config.passcodeHash;
}

export function isBarcodeSessionUnlocked(passcodeHash: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SESSION_STORAGE_KEY) === passcodeHash;
  } catch {
    return false;
  }
}

export function markBarcodeSessionUnlocked(passcodeHash: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, passcodeHash);
  } catch {}
}

export function clearBarcodeSessionUnlock(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {}
}
