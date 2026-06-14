import { getDb } from './database';
import type { HistoryEntry } from '../../shared/tab-types';

interface HistoryRow {
  id: number;
  url: string;
  title: string | null;
  favicon: string | null;
  visit_time: number;
  visit_count: number;
}

function rowToEntry(row: HistoryRow): HistoryEntry {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    favicon: row.favicon,
    visitTime: row.visit_time,
    visitCount: row.visit_count,
  };
}

export function addHistoryEntry(profileId: string, url: string, title: string, favicon: string | null): void {
  const db = getDb();
  const existing = db.prepare('SELECT id, visit_count FROM history WHERE url = ? AND profile_id = ?').get(url, profileId) as
    | { id: number; visit_count: number }
    | undefined;
  const now = Date.now();
  if (existing) {
    db.prepare('UPDATE history SET visit_count = visit_count + 1, visit_time = ?, title = COALESCE(?, title), favicon = COALESCE(?, favicon) WHERE id = ?').run(
      now,
      title || null,
      favicon || null,
      existing.id,
    );
  } else {
    db.prepare('INSERT INTO history (profile_id, url, title, favicon, visit_time, visit_count) VALUES (?, ?, ?, ?, ?, 1)').run(
      profileId,
      url,
      title || null,
      favicon || null,
      now,
    );
  }
}

export function addHistoryEntryWithTime(profileId: string, url: string, title: string, favicon: string | null, visitTime: number, visitCount = 1): void {
  const db = getDb();
  const existing = db.prepare('SELECT id, visit_count FROM history WHERE url = ? AND profile_id = ?').get(url, profileId) as
    | { id: number; visit_count: number }
    | undefined;
  if (existing) {
    db.prepare(
      'UPDATE history SET visit_count = visit_count + ?, visit_time = MAX(visit_time, ?), title = COALESCE(?, title), favicon = COALESCE(?, favicon) WHERE id = ?'
    ).run(visitCount, visitTime, title || null, favicon || null, existing.id);
  } else {
    db.prepare(
      'INSERT INTO history (profile_id, url, title, favicon, visit_time, visit_count) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(profileId, url, title || null, favicon || null, visitTime, visitCount);
  }
}

export function getHistory(profileId: string, limit = 500): HistoryEntry[] {
  const rows = getDb().prepare('SELECT * FROM history WHERE profile_id = ? ORDER BY visit_time DESC LIMIT ?').all(profileId, limit) as HistoryRow[];
  return rows.map(rowToEntry);
}

export function searchHistory(profileId: string, query: string, limit = 20): HistoryEntry[] {
  const wildcard = `%${query}%`;
  const rows = getDb()
    .prepare(
      'SELECT * FROM history WHERE (url LIKE ? OR title LIKE ?) AND profile_id = ? ORDER BY visit_count DESC, visit_time DESC LIMIT ?',
    )
    .all(wildcard, wildcard, profileId, limit) as HistoryRow[];
  return rows.map(rowToEntry);
}

export function getMostVisited(profileId: string, limit = 9): HistoryEntry[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM history WHERE url NOT LIKE 'chrome://%' AND profile_id = ? ORDER BY visit_count DESC, visit_time DESC LIMIT ?",
    )
    .all(profileId, limit) as HistoryRow[];
  return rows.map(rowToEntry);
}

export function deleteHistoryEntry(profileId: string, id: number): void {
  getDb().prepare('DELETE FROM history WHERE id = ? AND profile_id = ?').run(id, profileId);
}

export function clearHistorySince(profileId: string, sinceMs: number): void {
  getDb().prepare('DELETE FROM history WHERE visit_time >= ? AND profile_id = ?').run(sinceMs, profileId);
}

export function clearAllHistory(profileId: string): void {
  getDb().prepare('DELETE FROM history WHERE profile_id = ?').run(profileId);
}
