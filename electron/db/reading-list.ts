import { getDb } from './database';
import type { ReadingListItem } from '../../shared/tab-types';

interface ReadingListRow {
  id: number;
  url: string;
  title: string;
  favicon: string | null;
  created_at: number;
  read_status: number;
}

function rowToReadingListItem(row: ReadingListRow): ReadingListItem {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    favicon: row.favicon,
    createdAt: row.created_at,
    readStatus: row.read_status,
  };
}

export function addReadingItem(profileId: string, item: { url: string; title: string; favicon?: string | null }): ReadingListItem {
  const db = getDb();
  const now = Date.now();
  const result = db
    .prepare(
      `INSERT INTO reading_list (profile_id, url, title, favicon, created_at, read_status) VALUES (?, ?, ?, ?, ?, 0)
       ON CONFLICT(url, profile_id) DO UPDATE SET title = excluded.title, favicon = excluded.favicon
       RETURNING *`,
    )
    .get(profileId, item.url, item.title, item.favicon || null, now) as ReadingListRow;
  return rowToReadingListItem(result);
}

export function removeReadingItem(profileId: string, url: string): void {
  getDb().prepare('DELETE FROM reading_list WHERE url = ? AND profile_id = ?').run(url, profileId);
}

export function updateReadingItemStatus(profileId: string, id: number, status: number): void {
  getDb().prepare('UPDATE reading_list SET read_status = ? WHERE id = ? AND profile_id = ?').run(status, id, profileId);
}

export function getAllReadingItems(profileId: string): ReadingListItem[] {
  const rows = getDb()
    .prepare('SELECT * FROM reading_list WHERE profile_id = ? ORDER BY created_at DESC')
    .all(profileId) as ReadingListRow[];
  return rows.map(rowToReadingListItem);
}
