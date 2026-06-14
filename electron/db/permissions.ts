import { getDb } from './database';

export interface SitePermission {
  origin: string;
  permission: string;
  setting: 'allow' | 'block' | 'ask';
}

export function getSitePermission(profileId: string, origin: string, permission: string): 'allow' | 'block' | 'ask' {
  try {
    const db = getDb();
    const row = db
      .prepare('SELECT setting FROM permissions WHERE origin = ? AND permission = ? AND profile_id = ?')
      .get(origin, permission, profileId) as { setting: string } | undefined;
    return (row?.setting as 'allow' | 'block' | 'ask') || 'ask';
  } catch {
    return 'ask';
  }
}

export function setSitePermission(profileId: string, origin: string, permission: string, setting: 'allow' | 'block' | 'ask'): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO permissions (profile_id, origin, permission, setting)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(origin, permission, profile_id) DO UPDATE SET setting = excluded.setting
    `).run(profileId, origin, permission, setting);
  } catch (err) {
    console.error('setSitePermission failed:', err);
  }
}

export function getSitePermissions(profileId: string, origin: string): SitePermission[] {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM permissions WHERE origin = ? AND profile_id = ?')
      .all(origin, profileId) as SitePermission[];
    return rows;
  } catch {
    return [];
  }
}

export function getAllPermissions(profileId: string): SitePermission[] {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM permissions WHERE profile_id = ?')
      .all(profileId) as SitePermission[];
    return rows;
  } catch {
    return [];
  }
}

export function deleteOriginPermissions(profileId: string, origin: string): void {
  try {
    const db = getDb();
    db.prepare('DELETE FROM permissions WHERE origin = ? AND profile_id = ?').run(origin, profileId);
  } catch (err) {
    console.error('deleteOriginPermissions failed:', err);
  }
}
