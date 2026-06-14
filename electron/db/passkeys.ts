import { getDb } from './database';
import { encryptValue, decryptValue } from '../security/app-key';

export interface PasskeyRow {
  id: number;
  rp_id: string;
  user_id: string;
  user_name: string;
  user_display_name: string;
  credential_id: string;
  public_key: string;
  encrypted_private_key: string;
  created_at: number;
  times_used: number;
}

export interface PasskeyEntry {
  id: number;
  rpId: string;
  userId: string;
  userName: string;
  userDisplayName: string;
  credentialId: string;
  publicKey: string;
  createdAt: number;
  timesUsed: number;
}

export interface DecryptedPasskeyEntry extends PasskeyEntry {
  privateKey: string;
}

function rowToEntry(row: PasskeyRow): PasskeyEntry {
  return {
    id: row.id,
    rpId: row.rp_id,
    userId: row.user_id,
    userName: row.user_name,
    userDisplayName: row.user_display_name,
    credentialId: row.credential_id,
    publicKey: row.public_key,
    createdAt: row.created_at,
    timesUsed: row.times_used,
  };
}

export function addPasskey(profileId: string, p: {
  rpId: string;
  userId: string;
  userName: string;
  userDisplayName: string;
  credentialId: string;
  publicKey: string;
  privateKey: string;
}): PasskeyEntry {
  const db = getDb();
  const now = Date.now();
  const encryptedPrivKey = encryptValue(p.privateKey);
  const row = db
    .prepare(
      `INSERT INTO passkeys (profile_id, rp_id, user_id, user_name, user_display_name, credential_id, public_key, encrypted_private_key, created_at, times_used)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0) RETURNING *`
    )
    .get(profileId, p.rpId, p.userId, p.userName, p.userDisplayName, p.credentialId, p.publicKey, encryptedPrivKey, now) as PasskeyRow;
  return rowToEntry(row);
}

export function getPasskeysForRpId(profileId: string, rpId: string): DecryptedPasskeyEntry[] {
  const rows = getDb()
    .prepare('SELECT * FROM passkeys WHERE profile_id = ? AND rp_id = ? ORDER BY times_used DESC')
    .all(profileId, rpId) as PasskeyRow[];
  return rows.map((row) => ({
    ...rowToEntry(row),
    privateKey: decryptValue(row.encrypted_private_key),
  }));
}

export function getAllPasskeys(profileId: string): PasskeyEntry[] {
  const rows = getDb()
    .prepare('SELECT * FROM passkeys WHERE profile_id = ? ORDER BY rp_id, times_used DESC')
    .all(profileId) as PasskeyRow[];
  return rows.map(rowToEntry);
}

export function deletePasskey(profileId: string, id: number): void {
  getDb().prepare('DELETE FROM passkeys WHERE profile_id = ? AND id = ?').run(profileId, id);
}

export function incrementPasskeyTimesUsed(profileId: string, id: number): void {
  getDb().prepare('UPDATE passkeys SET times_used = times_used + 1 WHERE profile_id = ? AND id = ?').run(profileId, id);
}
