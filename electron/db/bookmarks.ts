import { getDb } from './database';
import type { Bookmark } from '../../shared/tab-types';

interface BookmarkRow {
  id: number;
  url: string;
  title: string;
  favicon: string | null;
  folder: string;
  created_at: number;
  position: number;
}

function rowToBookmark(row: BookmarkRow): Bookmark {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    favicon: row.favicon,
    folder: row.folder,
    createdAt: row.created_at,
    position: row.position,
  };
}

export function addBookmark(profileId: string, b: Bookmark): Bookmark {
  const db = getDb();
  const now = b.createdAt || Date.now();
  const folder = b.folder || 'Bookmarks bar';
  const maxPos =
    (db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM bookmarks WHERE folder = ? AND profile_id = ?').get(folder, profileId) as { m: number })
      .m + 1;
  const result = db
    .prepare(
      `INSERT INTO bookmarks (profile_id, url, title, favicon, folder, created_at, position) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(url, profile_id) DO UPDATE SET title = excluded.title, favicon = excluded.favicon, folder = excluded.folder
       RETURNING *`,
    )
    .get(profileId, b.url, b.title, b.favicon || null, folder, now, b.position ?? maxPos) as BookmarkRow;
  return rowToBookmark(result);
}

export function removeBookmark(profileId: string, url: string): void {
  getDb().prepare('DELETE FROM bookmarks WHERE url = ? AND profile_id = ?').run(url, profileId);
  const { addTombstone } = require('./sync-tombstones');
  addTombstone(profileId, 'bookmark', url);
}

export function getAllBookmarks(profileId: string): Bookmark[] {
  const rows = getDb()
    .prepare('SELECT * FROM bookmarks WHERE profile_id = ? ORDER BY folder, position, created_at')
    .all(profileId) as BookmarkRow[];
  return rows.map(rowToBookmark);
}

export function getBookmarksBar(profileId: string): Bookmark[] {
  const rows = getDb()
    .prepare("SELECT * FROM bookmarks WHERE folder = 'Bookmarks bar' AND profile_id = ? ORDER BY position, created_at")
    .all(profileId) as BookmarkRow[];
  return rows.map(rowToBookmark);
}

export function searchBookmarks(profileId: string, query: string, limit = 10): Bookmark[] {
  const wildcard = `%${query}%`;
  const rows = getDb()
    .prepare('SELECT * FROM bookmarks WHERE (url LIKE ? OR title LIKE ?) AND profile_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(wildcard, wildcard, profileId, limit) as BookmarkRow[];
  return rows.map(rowToBookmark);
}

export function isBookmarked(profileId: string, url: string): boolean {
  const row = getDb().prepare('SELECT 1 FROM bookmarks WHERE url = ? AND profile_id = ?').get(url, profileId);
  return !!row;
}

export function updateBookmark(profileId: string, b: Bookmark): void {
  if (!b.id) return;
  getDb()
    .prepare('UPDATE bookmarks SET title = ?, folder = ?, position = ? WHERE id = ? AND profile_id = ?')
    .run(b.title, b.folder, b.position, b.id, profileId);
}

// ----- Folders -----

export function getAllFolders(profileId: string): string[] {
  const rows = getDb().prepare('SELECT name FROM bookmark_folders WHERE profile_id = ? ORDER BY name').all(profileId) as { name: string }[];
  return rows.map((r) => r.name);
}

export function addFolder(profileId: string, name: string): void {
  getDb().prepare('INSERT OR IGNORE INTO bookmark_folders (profile_id, name) VALUES (?, ?)').run(profileId, name);
}

export function renameFolder(profileId: string, oldName: string, newName: string): void {
  const db = getDb();
  db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO bookmark_folders (profile_id, name) VALUES (?, ?)').run(profileId, newName);
    db.prepare('UPDATE bookmarks SET folder = ? WHERE folder = ? AND profile_id = ?').run(newName, oldName, profileId);
    
    // Update subfolders recursively (e.g. "oldName/sub" -> "newName/sub")
    const subfolders = db.prepare('SELECT name FROM bookmark_folders WHERE name LIKE ? AND profile_id = ?')
      .all(`${oldName}/%`, profileId) as { name: string }[];
    for (const sub of subfolders) {
      const suffix = sub.name.slice(oldName.length);
      const newSubName = newName + suffix;
      db.prepare('INSERT OR IGNORE INTO bookmark_folders (profile_id, name) VALUES (?, ?)').run(profileId, newSubName);
      db.prepare('UPDATE bookmarks SET folder = ? WHERE folder = ? AND profile_id = ?').run(newSubName, sub.name, profileId);
      db.prepare('DELETE FROM bookmark_folders WHERE name = ? AND profile_id = ?').run(sub.name, profileId);
    }
    
    db.prepare('DELETE FROM bookmark_folders WHERE name = ? AND profile_id = ?').run(oldName, profileId);
  })();
}

export function deleteFolder(profileId: string, name: string): void {
  if (name === 'Bookmarks bar' || name === 'Other bookmarks') return;
  const db = getDb();
  db.transaction(() => {
    db.prepare("UPDATE bookmarks SET folder = 'Bookmarks bar' WHERE folder = ? AND profile_id = ?").run(name, profileId);
    db.prepare('DELETE FROM bookmark_folders WHERE name = ? AND profile_id = ?').run(name, profileId);
    
    // Clean up subfolders recursively
    const subfolders = db.prepare('SELECT name FROM bookmark_folders WHERE name LIKE ? AND profile_id = ?')
      .all(`${name}/%`, profileId) as { name: string }[];
    for (const sub of subfolders) {
      db.prepare("UPDATE bookmarks SET folder = 'Bookmarks bar' WHERE folder = ? AND profile_id = ?").run(sub.name, profileId);
      db.prepare('DELETE FROM bookmark_folders WHERE name = ? AND profile_id = ?').run(sub.name, profileId);
    }
  })();
}
