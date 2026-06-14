import { getDb } from './database';
import { DEFAULT_SETTINGS, type AppSettings } from '../../shared/settings-types';
import { encryptValue, decryptValue } from '../security/app-key';

interface SettingRow {
  key: string;
  value: string;
}

// In-memory cache for settings to avoid repeated SQL queries on hot paths
const settingsCache = new Map<string, { data: AppSettings }>();

export function getAllSettings(profileId: string): AppSettings {
  const cached = settingsCache.get(profileId);
  if (cached) {
    return cached.data;
  }
  const rows = getDb().prepare('SELECT key, value FROM settings WHERE profile_id = ?').all(profileId) as SettingRow[];
  const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    try {
      let val = JSON.parse(row.value);
      if ((row.key === 'aiApiKey' || row.key === 'safeBrowsingApiKey') && typeof val === 'string' && val) {
        val = '••••••••';
      }
      settings[row.key] = val;
    } catch {
      settings[row.key] = row.value;
    }
  }
  // Never expose OAuth tokens (access/refresh) to the renderer. Main-process
  // code reads them directly via getStoredGoogleToken(), not through here.
  delete settings.googleTokens;
  const result = settings as unknown as AppSettings;
  settingsCache.set(profileId, { data: result });
  return result;
}

export function invalidateSettingsCache(profileId?: string): void {
  if (profileId) {
    settingsCache.delete(profileId);
  } else {
    settingsCache.clear();
  }
}

/** Real Safe Browsing API key for main-process checks (the renderer only ever sees the mask). */
export function getSafeBrowsingApiKey(profileId: string): string {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ? AND profile_id = ?').get('safeBrowsingApiKey', profileId) as SettingRow | undefined;
  if (!row) return '';
  try {
    const v = JSON.parse(row.value);
    return typeof v === 'string' ? v : '';
  } catch {
    return '';
  }
}

export function getDecryptedApiKey(profileId: string): string | null {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ? AND profile_id = ?').get('aiApiKey', profileId) as SettingRow | undefined;
  if (!row) return null;
  try {
    const val = JSON.parse(row.value);
    if (typeof val === 'string' && val) {
      return decryptValue(val);
    }
  } catch (err) {
    console.error('Failed to decrypt aiApiKey:', err);
  }
  return null;
}

export function setSetting<K extends keyof AppSettings>(profileId: string, key: K, value: AppSettings[K]): void {
  if ((key === 'aiApiKey' || key === 'safeBrowsingApiKey') && value === '••••••••') {
    return;
  }
  let valToSave = value;
  if (key === 'aiApiKey' && typeof value === 'string') {
    valToSave = value ? (encryptValue(value) as any) : '';
  }

  invalidateSettingsCache(profileId);
  const db = getDb();
  if (key === 'profiles') {
    // Sync with all profiles in settings table plus profiles in the array
    const profileIdsFromValue = Array.isArray(value) ? (value as any[]).map(p => p.id).filter(Boolean) : [];
    const distinctRows = db.prepare('SELECT DISTINCT profile_id FROM settings').all() as { profile_id: string }[];
    const allProfileIds = Array.from(new Set([...profileIdsFromValue, ...distinctRows.map(r => r.profile_id)]));
    
    const stmt = db.prepare('INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?) ON CONFLICT(key, profile_id) DO UPDATE SET value = excluded.value');
    const txn = db.transaction(() => {
      for (const pid of allProfileIds) {
        stmt.run(pid, key, JSON.stringify(valToSave));
      }
    });
    txn();
    // Invalidate cache for all profiles that were updated
    for (const pid of allProfileIds) {
      invalidateSettingsCache(pid);
    }
  } else {
    db.prepare('INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?) ON CONFLICT(key, profile_id) DO UPDATE SET value = excluded.value')
      .run(profileId, key, JSON.stringify(valToSave));
  }
}

export function deleteProfileData(profileId: string): void {
  invalidateSettingsCache(profileId);
  const db = getDb();
  const tables = [
    'history',
    'bookmarks',
    'reading_list',
    'downloads',
    'settings',
    'permissions',
    'passwords',
    'extensions',
    'bookmark_folders',
    'tab_groups',
    'shortcuts',
    'passkeys',
    'addresses',
    'payment_methods',
    'open_tabs'
  ];
  const txn = db.transaction(() => {
    for (const table of tables) {
      try {
        db.prepare(`DELETE FROM ${table} WHERE profile_id = ?`).run(profileId);
      } catch (err) {
        console.error(`Failed to delete profile data from ${table}:`, err);
      }
    }
  });
  txn();
}

export function resetSettings(profileId: string): AppSettings {
  invalidateSettingsCache(profileId);
  const db = getDb();
  db.prepare('DELETE FROM settings WHERE profile_id = ?').run(profileId);
  const insert = db.prepare('INSERT OR IGNORE INTO settings (profile_id, key, value) VALUES (?, ?, ?)');
  const txn = db.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      let valToSave = value;
      if (key === 'aiApiKey' && typeof value === 'string' && value) {
        valToSave = encryptValue(value);
      }
      insert.run(profileId, key, JSON.stringify(valToSave));
    }
  });
  txn();
  return getAllSettings(profileId);
}

