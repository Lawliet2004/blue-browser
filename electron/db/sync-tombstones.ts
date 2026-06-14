import { getDb } from './database';

export function addTombstone(profileId: string, entityType: string, entityId: string): void {
  try {
    const db = getDb();
    db.prepare('INSERT OR REPLACE INTO sync_tombstones (entity_id, entity_type, deleted_at, profile_id) VALUES (?, ?, ?, ?)')
      .run(entityId, entityType, Date.now(), profileId);
  } catch (err) {
    console.error('Failed to add tombstone:', err);
  }
}

export function getTombstonesSince(profileId: string, sinceTs: number): { type: string; id: string; deletedAt: number }[] {
  try {
    const rows = getDb()
      .prepare('SELECT entity_id, entity_type, deleted_at FROM sync_tombstones WHERE profile_id = ? AND deleted_at > ?')
      .all(profileId, sinceTs) as any[];
    return rows.map(r => ({ type: r.entity_type, id: r.entity_id, deletedAt: r.deleted_at }));
  } catch {
    return [];
  }
}

export function clearOldTombstones(profileId: string, beforeTs: number): void {
  try {
    getDb().prepare('DELETE FROM sync_tombstones WHERE profile_id = ? AND deleted_at < ?').run(profileId, beforeTs);
  } catch {}
}
