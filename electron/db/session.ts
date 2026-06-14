import { getDb } from './database';
import { SessionTab } from '../../shared/tab-types';

export function saveTabs(profileId: string, tabs: SessionTab[]): void {
  const db = getDb();
  db.transaction(() => {
    // Delete old tabs for this profile
    db.prepare('DELETE FROM open_tabs WHERE profile_id = ?').run(profileId);

    const insert = db.prepare(`
      INSERT INTO open_tabs (id, profile_id, window_id, url, title, favicon, is_active, is_pinned, group_id, order_index)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const tab of tabs) {
      insert.run(
        tab.id,
        profileId,
        tab.windowId,
        tab.url,
        tab.title,
        tab.favicon,
        tab.isActive ? 1 : 0,
        tab.isPinned ? 1 : 0,
        tab.groupId,
        tab.orderIndex
      );
    }
  })();
}

export function getSessionTabs(profileId: string): SessionTab[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM open_tabs WHERE profile_id = ? ORDER BY order_index ASC').all(profileId) as any[];

  return rows.map((row) => ({
    id: row.id,
    profileId: row.profile_id,
    windowId: row.window_id,
    url: row.url,
    title: row.title,
    favicon: row.favicon,
    isActive: row.is_active === 1,
    isPinned: row.is_pinned === 1,
    groupId: row.group_id,
    orderIndex: row.order_index,
  }));
}

export function clearSession(profileId: string): void {
  getDb().prepare('DELETE FROM open_tabs WHERE profile_id = ?').run(profileId);
}
