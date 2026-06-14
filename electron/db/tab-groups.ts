import { getDb } from './database';
import type { TabGroup } from '../../shared/tab-types';

export function getAllTabGroups(profileId: string): TabGroup[] {
  const db = getDb();
  const rows = db.prepare('SELECT id, title, color, collapsed FROM tab_groups WHERE profile_id = ?').all(profileId) as any[];
  return rows.map((r) => ({
    id: r.id,
    windowId: '', // windowId is transient and managed by browserStore
    title: r.title,
    color: r.color,
    collapsed: Boolean(r.collapsed),
  }));
}

export function upsertTabGroup(profileId: string, g: TabGroup): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO tab_groups (profile_id, id, title, color, collapsed) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id, profile_id) DO UPDATE SET title = excluded.title, color = excluded.color, collapsed = excluded.collapsed`
  ).run(profileId, g.id, g.title, g.color, g.collapsed ? 1 : 0);
}

export function deleteTabGroup(profileId: string, id: string): void {
  try {
    const db = getDb();
    db.prepare('DELETE FROM tab_groups WHERE id = ? AND profile_id = ?').run(id, profileId);
    const { addTombstone } = require('./sync-tombstones');
    addTombstone(profileId, 'tabGroup', id);
  } catch (err) {
    console.error('Failed to delete tab group:', err);
  }
}
