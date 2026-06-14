import { encryptValue, decryptValue } from '../security/app-key';
import { getAllBookmarks, addBookmark } from '../db/bookmarks';
import { getHistory, addHistoryEntry } from '../db/history';
import { getAllSettings, setSetting } from '../db/settings';
import { getAllDecryptedPasswords, addPassword } from '../db/passwords';
import { getAllTabGroups, upsertTabGroup } from '../db/tab-groups';
import { getDb } from '../db/database';
import { pullFromDrive, pushToDrive } from './google-drive-sync';
import { getStoredGoogleAccount } from '../google-oauth';
import type { Bookmark, HistoryEntry, PasswordEntry, TabGroup, Tab } from '../../shared/tab-types';
import type { AppSettings } from '../../shared/settings-types';

interface SyncPayload {
  version: number;
  timestamp: number;
  deviceId: string;
  bookmarks: Bookmark[];
  history: HistoryEntry[];
  passwords: any[];
  settings: Partial<AppSettings>;
  tabGroups: TabGroup[];
  openTabs: Tab[];
  deleted?: {
    bookmarks: string[]; // url
    passwords: string[]; // origin|username
    tabGroups: string[]; // id
  };
}

export function getLastSyncedTimestamp(profileId: string): number | null {
  try {
    const row = getDb().prepare("SELECT value FROM settings WHERE key = 'lastSyncedTs' AND profile_id = ?").get(profileId) as { value: string } | undefined;
    if (row) return parseInt(row.value, 10);
  } catch { /* ignore */ }
  return null;
}

function setLastSyncedTimestamp(profileId: string, ts: number): void {
  getDb().prepare("INSERT INTO settings (profile_id, key, value) VALUES (?, 'lastSyncedTs', ?) ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value").run(profileId, ts.toString());
}

export class SyncEngine {
  private deviceId = process.env.COMPUTERNAME || 'unknown-device';
  private profileId: string;

  constructor(profileId: string = 'default') {
    this.profileId = profileId;
  }

  async performSync(allTabs: Tab[]): Promise<void> {
    const settings = getAllSettings(this.profileId);
    const googleAccount = getStoredGoogleAccount(this.profileId);
    const useDrive = googleAccount && settings.syncEnabled;

    try {
      if (useDrive) {
        console.log('[sync] starting Google Drive sync...');
        const remoteEncrypted = await pullFromDrive(this.profileId);
        if (remoteEncrypted) {
          const remoteState = JSON.parse(decryptValue(remoteEncrypted)) as SyncPayload;
          await this.mergeState(remoteState);
        }
      } else if (settings.syncEnabled) {
        console.log(`[sync] starting sync cycle with ${settings.syncServerUrl}...`);
        const remoteEncrypted = await this.pullRemote(settings.syncServerUrl);
        if (remoteEncrypted) {
          const remoteState = JSON.parse(decryptValue(remoteEncrypted)) as SyncPayload;
          await this.mergeState(remoteState);
        }
      }

      const { getTombstonesSince, clearOldTombstones } = require('../db/sync-tombstones');
      const lastTs = getLastSyncedTimestamp(this.profileId) || 0;
      const tombstones = getTombstonesSince(this.profileId, lastTs);
      
      const localState: SyncPayload = {
        version: 1,
        timestamp: Date.now(),
        deviceId: this.deviceId,
        bookmarks: getAllBookmarks(this.profileId),
        history: getHistory(this.profileId, 200),
        passwords: getAllDecryptedPasswords(this.profileId).map(p => ({
          ...p,
          passwordValue: p.password,
        })),
        settings: getAllSettings(this.profileId),
        tabGroups: getAllTabGroups(this.profileId),
        openTabs: allTabs,
        deleted: {
          bookmarks: tombstones.filter((t: any) => t.type === 'bookmark').map((t: any) => t.id),
          passwords: tombstones.filter((t: any) => t.type === 'password').map((t: any) => t.id),
          tabGroups: tombstones.filter((t: any) => t.type === 'tabGroup').map((t: any) => t.id),
        }
      };

      const encryptedLocal = encryptValue(JSON.stringify(localState));

      if (useDrive) {
        await pushToDrive(this.profileId, encryptedLocal);
      } else if (settings.syncEnabled) {
        await this.pushLocal(settings.syncServerUrl, encryptedLocal);
      }

      const newTs = Date.now();
      setLastSyncedTimestamp(this.profileId, newTs);
      // Keep tombstones for 30 days
      clearOldTombstones(this.profileId, newTs - 30 * 24 * 60 * 60 * 1000);
      console.log('[sync] sync cycle completed successfully');
    } catch (err) {
      console.error('[sync] sync failed:', err);
    }
  }

  private async pullRemote(serverUrl: string): Promise<string | null> {
    try {
      const resp = await fetch(`${serverUrl}/sync/pull/all_data`, {
        headers: { 'Authorization': `Bearer ${this.profileId}` },
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      return data.payload;
    } catch {
      return null;
    }
  }

  private async pushLocal(serverUrl: string, payload: string): Promise<void> {
    try {
      await fetch(`${serverUrl}/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.profileId}`,
        },
        body: JSON.stringify({ category: 'all_data', payload }),
      });
    } catch { /* ignore push failures */ }
  }

  private async mergeState(remote: SyncPayload): Promise<void> {
    const { removeBookmark } = require('../db/bookmarks');
    const { getAllPasswords, deletePassword } = require('../db/passwords');
    const { deleteTabGroup } = require('../db/tab-groups');

    // Process remote deletions first
    if (remote.deleted) {
      if (remote.deleted.bookmarks?.length) {
        for (const url of remote.deleted.bookmarks) {
          removeBookmark(this.profileId, url);
        }
      }
      if (remote.deleted.passwords?.length) {
        const localPasswords = getAllPasswords(this.profileId);
        for (const key of remote.deleted.passwords) {
          const match = localPasswords.find((p: any) => `${p.origin}|${p.usernameValue}` === key);
          if (match) {
            deletePassword(this.profileId, match.id);
          }
        }
      }
      if (remote.deleted.tabGroups?.length) {
        for (const id of remote.deleted.tabGroups) {
          deleteTabGroup(this.profileId, id);
        }
      }
    }

    const localBookmarks = getAllBookmarks(this.profileId);
    const localUrls = new Set(localBookmarks.map((b: any) => b.url));
    for (const rb of remote.bookmarks) {
      if (!localUrls.has(rb.url) && (!remote.deleted || !remote.deleted.bookmarks.includes(rb.url))) {
        addBookmark(this.profileId, rb);
      }
    }

    const localPasswords = getAllDecryptedPasswords(this.profileId);
    const localKeys = new Set(localPasswords.map((p: any) => `${p.origin}|${p.usernameValue}`));
    for (const rp of remote.passwords) {
      const key = `${rp.origin}|${rp.usernameValue}`;
      if (!localKeys.has(key) && (!remote.deleted || !remote.deleted.passwords.includes(key))) {
        addPassword(this.profileId, {
          origin: rp.origin,
          actionUrl: rp.actionUrl,
          usernameElement: rp.usernameElement,
          passwordElement: rp.passwordElement,
          usernameValue: rp.usernameValue,
          passwordValue: rp.passwordValue,
          displayName: rp.displayName,
          avatarUrl: rp.avatarUrl,
        });
      }
    }

    const currentSettings = getAllSettings(this.profileId);
    for (const [key, value] of Object.entries(remote.settings)) {
      if (JSON.stringify(value) !== JSON.stringify((currentSettings as any)[key])) {
        setSetting(this.profileId, key as keyof AppSettings, value as any);
      }
    }

    const localGroups = getAllTabGroups(this.profileId);
    const localGroupIds = new Set(localGroups.map((g: any) => g.id));
    for (const rg of remote.tabGroups) {
      if (!localGroupIds.has(rg.id) && (!remote.deleted || !remote.deleted.tabGroups.includes(rg.id))) {
        upsertTabGroup(this.profileId, rg);
      }
    }

    for (const rh of remote.history) {
      addHistoryEntry(this.profileId, rh.url, rh.title || '', rh.favicon);
    }
  }
}
