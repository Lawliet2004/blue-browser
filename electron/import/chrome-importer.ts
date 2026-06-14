import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { randomUUID } from 'node:crypto';
import BetterSqlite3 from 'better-sqlite3';
import { addBookmark } from '../db/bookmarks';
import { type Bookmark } from '../../shared/tab-types';
import { addHistoryEntryWithTime } from '../db/history';
import { addPassword } from '../db/passwords';

/**
 * Copy a Chrome SQLite database to a temp file before reading it.
 * Chrome actively writes to its databases (History, Login Data) using WAL
 * mode. Opening them directly with better-sqlite3 (which holds synchronous
 * file-level locks) causes lock contention that can stall Chrome's own WAL
 * checkpoints, eventually leading to Chrome crashing.
 *
 * Copying first avoids any shared lock with the live Chrome process.
 */
function copyToTemp(srcPath: string): string {
  const tmpDir = os.tmpdir();
  const tmpFile = path.join(tmpDir, `chrome-clone-import-${randomUUID()}.db`);
  fs.copyFileSync(srcPath, tmpFile);
  return tmpFile;
}

function safeUnlink(filePath: string): void {
  try { fs.unlinkSync(filePath); } catch { /* best-effort */ }
}

export interface ChromePaths {
  bookmarksFile: string | null;
  historyDb: string | null;
  loginDataDb: string | null;
}

export function detectChromeProfile(): ChromePaths {
  let dataDir: string;

  switch (process.platform) {
    case 'win32':
      dataDir = path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'User Data');
      break;
    case 'darwin':
      dataDir = path.join(process.env.HOME || '', 'Library', 'Application Support', 'Google', 'Chrome');
      break;
    case 'linux':
      dataDir = path.join(process.env.HOME || '', '.config', 'google-chrome');
      break;
    default:
      return { bookmarksFile: null, historyDb: null, loginDataDb: null };
  }

  const defaultProfile = path.join(dataDir, 'Default');
  const bookmarksFile = path.join(defaultProfile, 'Bookmarks');
  const historyDb = path.join(defaultProfile, 'History');
  const loginDataDb = path.join(defaultProfile, 'Login Data');

  return {
    bookmarksFile: fs.existsSync(bookmarksFile) ? bookmarksFile : null,
    historyDb: fs.existsSync(historyDb) ? historyDb : null,
    loginDataDb: fs.existsSync(loginDataDb) ? loginDataDb : null,
  };
}

interface ChromeBookmarkNode {
  type: 'url' | 'folder';
  name: string;
  url?: string;
  children?: ChromeBookmarkNode[];
}

export function importChromeBookmarks(profileId: string, bookmarksPath: string): { count: number; errors: string[] } {
  const errors: string[] = [];
  let count = 0;

  try {
    const raw = fs.readFileSync(bookmarksPath, 'utf-8');
    const data = JSON.parse(raw);

    const walk = (nodes: ChromeBookmarkNode[] | undefined, folder: string) => {
      if (!nodes || !Array.isArray(nodes)) return;
      for (const node of nodes) {
        if (node.type === 'url' && node.url) {
          try {
            addBookmark(profileId, {
              url: node.url,
              title: node.name || node.url,
              favicon: null,
              folder: `Imported/${folder}`,
              createdAt: Date.now(),
              position: 0,
            } as Bookmark);
            count++;
          } catch (e) {
            errors.push(`Failed to import bookmark "${node.name}": ${String(e)}`);
          }
        } else if (node.type === 'folder' && node.children) {
          walk(node.children, folder ? `${folder}/${node.name}` : node.name);
        }
      }
    };

    const roots = data?.roots;
    if (roots) {
      if (roots.bookmark_bar?.children) walk(roots.bookmark_bar.children, 'Bookmarks bar');
      if (roots.other?.children) walk(roots.other.children, 'Other bookmarks');
      if (roots.synced?.children) walk(roots.synced.children, 'Mobile bookmarks');
    }
  } catch (e) {
    errors.push(`Failed to read or parse Chrome bookmarks: ${String(e)}`);
  }

  return { count, errors };
}

/**
 * Convert Chrome's WebKit/Chromium timestamp (microseconds since 1601-01-01)
 * to JavaScript epoch milliseconds.
 */
function chromeTimeToJsDate(chromeTime: number): number {
  return Math.floor(chromeTime / 1000 - 11644473600000);
}

export function importChromeHistory(profileId: string, historyDbPath: string): { count: number; errors: string[] } {
  const errors: string[] = [];
  let count = 0;
  let tmpFile: string | null = null;

  try {
    // Copy the live Chrome database to a temp file to avoid SQLite lock
    // contention with Chrome's active WAL writes. Opening Chrome's live
    // database directly can stall Chrome's checkpoint process over time.
    tmpFile = copyToTemp(historyDbPath);
    const db = new BetterSqlite3(tmpFile, { readonly: true });
    const rows = db
      .prepare('SELECT url, title, visit_count, last_visit_time FROM urls ORDER BY last_visit_time DESC LIMIT 5000')
      .all() as Array<{ url: string; title: string | null; visit_count: number; last_visit_time: number }>;

    for (const row of rows) {
      try {
        if (!row.url || row.url.startsWith('chrome://') || row.url.startsWith('chrome-extension://')) continue;
        const jsTime = chromeTimeToJsDate(row.last_visit_time);
        if (jsTime <= 0) continue;
        addHistoryEntryWithTime(
          profileId,
          row.url,
          row.title || row.url,
          null,
          jsTime,
          row.visit_count || 1,
        );
        count++;
      } catch (e) {
        errors.push(`Failed to import history entry "${row.url}": ${String(e)}`);
      }
    }
    db.close();
  } catch (e) {
    errors.push(`Failed to read Chrome history database: ${String(e)}`);
  } finally {
    if (tmpFile) safeUnlink(tmpFile);
  }

  return { count, errors };
}

export function importChromePasswords(profileId: string, loginDataPath: string): { count: number; errors: string[] } {
  const errors: string[] = [];
  let count = 0;
  let skippedEncrypted = 0;
  let tmpFile: string | null = null;

  try {
    // Copy the live Chrome database to a temp file to avoid SQLite lock
    // contention with Chrome's active WAL writes.
    tmpFile = copyToTemp(loginDataPath);
    const db = new BetterSqlite3(tmpFile, { readonly: true });
    const rows = db
      .prepare('SELECT origin_url, username_value, password_value FROM logins WHERE blacklisted_by_user = 0')
      .all() as Array<{ origin_url: string; username_value: string; password_value: Buffer | null }>;

    for (const row of rows) {
      try {
        if (!row.origin_url || !row.username_value) continue;
        const pw = row.password_value;
        if (!pw || pw.length === 0) continue;

        // Chrome encrypts passwords with DPAPI/Keychain — check for plaintext
        const isProbablyEncrypted = pw.some(
          (byte) => byte === 0 || (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d),
        ) || pw.length > 128;

        if (isProbablyEncrypted) {
          skippedEncrypted++;
          continue;
        }

        const passwordStr = pw.toString('utf-8');
        if (!passwordStr || passwordStr.length < 1) {
          skippedEncrypted++;
          continue;
        }

        let origin = row.origin_url;
        try {
          const u = new URL(origin);
          origin = u.origin;
        } catch {}

        addPassword(profileId, {
          origin,
          actionUrl: row.origin_url,
          usernameElement: '',
          passwordElement: '',
          usernameValue: row.username_value,
          passwordValue: passwordStr,
          displayName: origin,
          avatarUrl: '',
        });
        count++;
      } catch (e) {
        errors.push(`Failed to import password for "${row.origin_url}": ${String(e)}`);
      }
    }

    if (skippedEncrypted > 0) {
      errors.push(`${skippedEncrypted} password(s) could not be imported because they are encrypted by Chrome and cannot be decrypted.`);
    }

    db.close();
  } catch (e) {
    errors.push(`Failed to read Chrome Login Data database: ${String(e)}`);
  } finally {
    if (tmpFile) safeUnlink(tmpFile);
  }

  return { count, errors };
}
