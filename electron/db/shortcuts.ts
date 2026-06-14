import { getDb } from './database';

export interface Shortcut {
  action: string;
  key: string;
}

export function getAllShortcuts(profileId: string): Shortcut[] {
  return getDb().prepare('SELECT * FROM shortcuts WHERE profile_id = ?').all(profileId) as Shortcut[];
}

export function updateShortcut(profileId: string, action: string, key: string): void {
  getDb()
    .prepare('INSERT INTO shortcuts (profile_id, action, key) VALUES (?, ?, ?) ON CONFLICT(profile_id, action) DO UPDATE SET key = excluded.key')
    .run(profileId, action, key);
}

export function resetShortcutsToDefault(profileId: string): void {
  const db = getDb();
  db.transaction(() => {
    db.prepare('DELETE FROM shortcuts WHERE profile_id = ?').run(profileId);
    const defaultShortcuts = [
      { action: 'tab-new', key: 'Ctrl+T' },
      { action: 'tab-close', key: 'Ctrl+W' },
      { action: 'tab-restore', key: 'Ctrl+Shift+T' },
      { action: 'window-new', key: 'Ctrl+N' },
      { action: 'window-incognito', key: 'Ctrl+Shift+N' },
      { action: 'bookmarks-toggle', key: 'Ctrl+Shift+B' },
      { action: 'history-show', key: 'Ctrl+H' },
      { action: 'find-in-page', key: 'Ctrl+F' },
      { action: 'reload', key: 'Ctrl+R' },
      { action: 'hard-reload', key: 'Ctrl+Shift+R' },
      { action: 'sidebar-toggle', key: 'Ctrl+S' },
    ];
    const insert = db.prepare('INSERT INTO shortcuts (profile_id, action, key) VALUES (?, ?, ?)');
    for (const s of defaultShortcuts) {
      insert.run(profileId, s.action, s.key);
    }
  })();
}
