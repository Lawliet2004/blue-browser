/**
 * Application data encryption key.
 *
 * On first run, generates a 32-byte random key and seals it with Electron's
 * `safeStorage` API, which uses the OS keychain:
 *   - Windows: DPAPI (per-user, tied to login credentials)
 *   - macOS:   Keychain Services (gated by user keychain unlock)
 *   - Linux:   libsecret / kwallet (depends on desktop env)
 *
 * The encrypted key is persisted to userData/app-key.bin. Subsequent runs
 * decrypt it via safeStorage. If safeStorage isn't available (older Linux
 * without a secret service), we fall back to a key derived from a machine
 * identifier — better than nothing, but explicitly weaker.
 *
 * This key is NOT used for the SQLite database directly (we keep
 * `better-sqlite3` for build simplicity). It IS used for field-level
 * encryption of any future sensitive data: saved passwords, auth tokens,
 * cookies of authenticated services. Until that data exists, the key
 * sits unused — but the infrastructure is ready.
 */
import { app, safeStorage } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

let cachedKey: Buffer | null = null;

function keyFilePath(): string {
  return path.join(app.getPath('userData'), 'app-key.bin');
}

function fallbackKey(): Buffer {
  // Derive a machine-stable key when safeStorage is unavailable.
  // Note: this is recoverable by anyone with FS access — so safeStorage
  // is strongly preferred.
  const machineId = `${process.platform}|${app.getName()}|${app.getPath('userData')}`;
  return crypto.scryptSync(machineId, 'chrome-clone-fallback', 32);
}

/**
 * Get-or-create the app encryption key. Returns a 32-byte Buffer.
 */
export function getAppKey(): Buffer {
  if (cachedKey) return cachedKey;

  const file = keyFilePath();

  if (!safeStorage.isEncryptionAvailable()) {
    console.warn('[security] safeStorage unavailable; using fallback derived key');
    cachedKey = fallbackKey();
    return cachedKey;
  }

  // Existing key — decrypt
  if (fs.existsSync(file)) {
    try {
      const enc = fs.readFileSync(file);
      const decrypted = safeStorage.decryptString(enc);
      const buf = Buffer.from(decrypted, 'base64');
      if (buf.length === 32) {
        cachedKey = buf;
        return cachedKey;
      }
    } catch (err) {
      console.error('[security] failed to read app key, regenerating', err);
    }
  }

  // First run — generate, seal, persist
  const key = crypto.randomBytes(32);
  const enc = safeStorage.encryptString(key.toString('base64'));
  fs.writeFileSync(file, enc, { mode: 0o600 });
  cachedKey = key;
  return key;
}

/**
 * AES-256-GCM encryption helper for sensitive at-rest values.
 * Output format (base64): nonce(12) || ciphertext || authTag(16).
 */
export function encryptValue(plaintext: string): string {
  const key = getAppKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, ct, tag]).toString('base64');
}

export function decryptValue(packed: string): string {
  const key = getAppKey();
  const buf = Buffer.from(packed, 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(buf.length - 16);
  const ct = buf.subarray(12, buf.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}
