import { getDb } from './database';
import type { DownloadItem } from '../../shared/tab-types';

interface DownloadRow {
  id: number;
  url: string;
  filename: string;
  save_path: string | null;
  total_bytes: number;
  received_bytes: number;
  state: DownloadItem['state'];
  started_at: number;
  completed_at: number | null;
}

function rowToItem(row: DownloadRow): DownloadItem {
  return {
    id: row.id,
    url: row.url,
    filename: row.filename,
    savePath: row.save_path,
    totalBytes: row.total_bytes,
    receivedBytes: row.received_bytes,
    state: row.state,
    startedAt: row.started_at,
    completedAt: row.completed_at,
  };
}

export function addDownloadEntry(profileId: string, url: string, filename: string, totalBytes: number): number {
  const result = getDb()
    .prepare(
      'INSERT INTO downloads (profile_id, url, filename, total_bytes, started_at, state) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(profileId, url, filename, totalBytes, Date.now(), 'in_progress');
  return Number(result.lastInsertRowid);
}

export function updateDownloadProgress(profileId: string, id: number, receivedBytes: number, state: DownloadItem['state']): void {
  getDb()
    .prepare('UPDATE downloads SET received_bytes = ?, state = ? WHERE id = ? AND profile_id = ?')
    .run(receivedBytes, state, id, profileId);
}

export function completeDownloadEntry(profileId: string, id: number, savePath: string, state: DownloadItem['state']): void {
  getDb()
    .prepare('UPDATE downloads SET save_path = ?, state = ?, completed_at = ? WHERE id = ? AND profile_id = ?')
    .run(savePath, state, Date.now(), id, profileId);
}

export function getAllDownloads(profileId: string, limit = 200): DownloadItem[] {
  const rows = getDb().prepare('SELECT * FROM downloads WHERE profile_id = ? ORDER BY started_at DESC LIMIT ?').all(profileId, limit) as DownloadRow[];
  return rows.map(rowToItem);
}

export function getDownload(profileId: string, id: number): DownloadItem | null {
  const row = getDb().prepare('SELECT * FROM downloads WHERE id = ? AND profile_id = ?').get(id, profileId) as DownloadRow | undefined;
  return row ? rowToItem(row) : null;
}

export function removeDownloadEntry(profileId: string, id: number): void {
  getDb().prepare('DELETE FROM downloads WHERE id = ? AND profile_id = ?').run(id, profileId);
}

export function clearAllDownloads(profileId: string): void {
  getDb().prepare("DELETE FROM downloads WHERE state != 'in_progress' AND profile_id = ?").run(profileId);
}
