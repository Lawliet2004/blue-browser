import { getDb } from './database';

export interface ExtensionEntry {
  id: string;
  path: string;
  name: string;
  version: string;
  manifestVersion?: number;
  permissions?: string[];
  installSource?: string;
  updatedAt?: number;
  warnings?: string[];
  enabled?: boolean;
}

export function addExtensionEntry(profileId: string, entry: ExtensionEntry): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT OR REPLACE INTO extensions (
        profile_id, id, path, name, version, manifestVersion, permissions, installSource, updatedAt, warnings, enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      profileId,
      entry.id,
      entry.path,
      entry.name,
      entry.version,
      entry.manifestVersion ?? 2,
      JSON.stringify(entry.permissions || []),
      entry.installSource || 'local',
      entry.updatedAt || Date.now(),
      JSON.stringify(entry.warnings || []),
      entry.enabled !== false ? 1 : 0
    );
  } catch (err) {
    console.error('addExtensionEntry failed:', err);
  }
}

export function removeExtensionEntry(profileId: string, id: string): void {
  try {
    const db = getDb();
    db.prepare('DELETE FROM extensions WHERE id = ? AND profile_id = ?').run(id, profileId);
  } catch (err) {
    console.error('removeExtensionEntry failed:', err);
  }
}

export function updateExtensionWarnings(profileId: string, id: string, warnings: string[]): void {
  try {
    const db = getDb();
    db.prepare('UPDATE extensions SET warnings = ? WHERE id = ? AND profile_id = ?').run(JSON.stringify(warnings), id, profileId);
  } catch (err) {
    console.error('updateExtensionWarnings failed:', err);
  }
}

export function setExtensionEnabledInDb(profileId: string, id: string, enabled: boolean): void {
  try {
    const db = getDb();
    db.prepare('UPDATE extensions SET enabled = ? WHERE id = ? AND profile_id = ?').run(enabled ? 1 : 0, id, profileId);
  } catch (err) {
    console.error('setExtensionEnabledInDb failed:', err);
  }
}

export function getAllExtensionsFromDb(profileId: string): ExtensionEntry[] {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM extensions WHERE profile_id = ?').all(profileId) as any[];
    return rows.map(r => ({
      ...r,
      permissions: JSON.parse(r.permissions || '[]'),
      warnings: JSON.parse(r.warnings || '[]'),
      enabled: r.enabled === 1
    }));
  } catch (err) {
    console.error('getAllExtensionsFromDb failed:', err);
    return [];
  }
}
