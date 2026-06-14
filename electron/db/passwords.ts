import { getDb } from './database';
import { safeStorage } from 'electron';
import type { PasswordEntry } from '../../shared/tab-types';

interface PasswordRow {
  id: number;
  origin: string;
  action_url: string;
  username_element: string;
  password_element: string;
  username_value: string;
  encrypted_password: string;
  display_name: string;
  avatar_url: string;
  created_at: number;
  updated_at: number;
  times_used: number;
}

/** Returns a safe entry — password field is empty. Call revealPassword() to decrypt. */
function rowToSafeEntry(row: PasswordRow): PasswordEntry {
  return {
    id: row.id,
    origin: row.origin,
    actionUrl: row.action_url,
    usernameElement: row.username_element,
    passwordElement: row.password_element,
    usernameValue: row.username_value,
    password: '',
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    timesUsed: row.times_used,
  };
}

/** Decrypts the password for a single row. Only used for targeted operations. */
function rowToDecryptedEntry(row: PasswordRow): PasswordEntry {
  let decrypted = '';
  try {
    if (safeStorage.isEncryptionAvailable()) {
      decrypted = safeStorage.decryptString(Buffer.from(row.encrypted_password, 'base64'));
    }
  } catch (err) {
    console.error('Failed to decrypt password', err);
  }
  
  return {
    ...rowToSafeEntry(row),
    password: decrypted,
  };
}

export interface AddPasswordPayload {
  origin: string;
  actionUrl: string;
  usernameElement: string;
  passwordElement: string;
  usernameValue: string;
  passwordValue: string;
  displayName: string;
  avatarUrl: string;
}

export function addPassword(profileId: string, p: AddPasswordPayload): PasswordEntry {
  const db = getDb();
  const now = Date.now();
  let encrypted = '';
  if (safeStorage.isEncryptionAvailable()) {
    encrypted = safeStorage.encryptString(p.passwordValue).toString('base64');
  }
  const result = db
    .prepare(
      `INSERT INTO passwords (profile_id, origin, action_url, username_element, password_element, username_value, encrypted_password, display_name, avatar_url, created_at, updated_at, times_used)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0) RETURNING *`,
    )
    .get(profileId, p.origin, p.actionUrl, p.usernameElement, p.passwordElement, p.usernameValue, encrypted, p.displayName, p.avatarUrl, now, now) as PasswordRow;
  return rowToSafeEntry(result);
}

export interface UpdatePasswordPayload {
  id: number;
  usernameValue?: string;
  passwordValue?: string;
  displayName?: string;
}

export function updatePassword(profileId: string, id: number, p: UpdatePasswordPayload): PasswordEntry {
  const db = getDb();
  const now = Date.now();

  const existing = db.prepare('SELECT * FROM passwords WHERE id = ?').get(id) as PasswordRow;
  if (!existing) throw new Error('Password not found');

  let encryptedPassword = existing.encrypted_password;
  if (p.passwordValue !== undefined && safeStorage.isEncryptionAvailable()) {
    encryptedPassword = safeStorage.encryptString(p.passwordValue).toString('base64');
  }

  db.prepare(
    'UPDATE passwords SET username_value = COALESCE(?, username_value), encrypted_password = ?, display_name = COALESCE(?, display_name), updated_at = ? WHERE id = ? AND profile_id = ?',
  ).run(p.usernameValue ?? null, encryptedPassword, p.displayName ?? null, now, id, profileId);

  const row = db.prepare('SELECT * FROM passwords WHERE id = ? AND profile_id = ?').get(id, profileId) as PasswordRow;
  return rowToSafeEntry(row);
}

/** Returns all saved passwords — passwords are NOT decrypted. */
export function getAllPasswords(profileId: string): PasswordEntry[] {
  const rows = getDb()
    .prepare('SELECT * FROM passwords WHERE profile_id = ? ORDER BY origin, times_used DESC')
    .all(profileId) as PasswordRow[];
  return rows.map(rowToSafeEntry);
}

/** Returns passwords for a specific origin — passwords are NOT decrypted. */
export function getPasswordsForOrigin(profileId: string, origin: string): PasswordEntry[] {
  const rows = getDb()
    .prepare('SELECT * FROM passwords WHERE origin = ? AND profile_id = ? ORDER BY times_used DESC')
    .all(origin, profileId) as PasswordRow[];
  return rows.map(rowToSafeEntry);
}

/** Searches passwords by origin or username — passwords are NOT decrypted. */
export function searchPasswords(profileId: string, query: string): PasswordEntry[] {
  const wildcard = `%${query}%`;
  const rows = getDb()
    .prepare('SELECT * FROM passwords WHERE (origin LIKE ? OR username_value LIKE ?) AND profile_id = ? ORDER BY origin, times_used DESC')
    .all(wildcard, wildcard, profileId) as PasswordRow[];
  return rows.map(rowToSafeEntry);
}

/** Decrypts and returns a single password by ID. Requires explicit intent. */
export function revealPassword(profileId: string, id: number): PasswordEntry | null {
  const row = getDb().prepare('SELECT * FROM passwords WHERE id = ? AND profile_id = ?').get(id, profileId) as PasswordRow | undefined;
  return row ? rowToDecryptedEntry(row) : null;
}

export function deletePassword(profileId: string, id: number): void {
  const db = getDb();
  const row = db.prepare('SELECT origin, username_value FROM passwords WHERE id = ? AND profile_id = ?').get(id, profileId) as { origin: string, username_value: string } | undefined;
  if (row) {
    const { addTombstone } = require('./sync-tombstones');
    addTombstone(profileId, 'password', `${row.origin}|${row.username_value}`);
  }
  db.prepare('DELETE FROM passwords WHERE id = ? AND profile_id = ?').run(id, profileId);
}

/**
 * Finds a matching password for auto-fill. This IS decrypted because
 * auto-fill requires the plaintext password to inject into the page.
 * This is a targeted lookup (by origin + element names), not a bulk dump.
 */
export function findMatchingPassword(
  profileId: string,
  origin: string,
  usernameElement?: string,
  passwordElement?: string,
): PasswordEntry | null {
  const db = getDb();
  let row: PasswordRow | undefined;
  if (usernameElement && passwordElement) {
    row = db
      .prepare('SELECT * FROM passwords WHERE origin = ? AND username_element = ? AND password_element = ? AND profile_id = ? LIMIT 1')
      .get(origin, usernameElement, passwordElement, profileId) as PasswordRow | undefined;
  }
  if (!row) {
    row = db
      .prepare('SELECT * FROM passwords WHERE origin = ? AND profile_id = ? LIMIT 1')
      .get(origin, profileId) as PasswordRow | undefined;
  }
  return row ? rowToDecryptedEntry(row) : null;
}

export function incrementTimesUsed(profileId: string, id: number): void {
  getDb().prepare('UPDATE passwords SET times_used = times_used + 1, updated_at = ? WHERE id = ? AND profile_id = ?').run(Date.now(), id, profileId);
}

/** Returns all saved passwords — passwords ARE decrypted. Used for Sync. */
export function getAllDecryptedPasswords(profileId: string): PasswordEntry[] {
  const rows = getDb()
    .prepare('SELECT * FROM passwords WHERE profile_id = ?')
    .all(profileId) as PasswordRow[];
  return rows.map(rowToDecryptedEntry);
}

export function clearAllPasswords(profileId: string): void {
  getDb().prepare('DELETE FROM passwords WHERE profile_id = ?').run(profileId);
}

export function clearPasswordsSince(profileId: string, since: number): void {
  getDb().prepare('DELETE FROM passwords WHERE profile_id = ? AND created_at >= ?').run(profileId, since);
}

