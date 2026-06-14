/**
 * Delta Sync Engine: replaces full-state-blob sync with delta-based sync.
 *
 * Instead of uploading the entire database every sync cycle, this engine:
 *   1. Tracks changes in a journal (change-journal.ts)
 *   2. Sends only unsynced changes (deltas) to the server
 *   3. Receives remote changes and merges them
 *   4. Resolves conflicts at field/entity level
 *   5. Supports offline queuing with retry
 *
 * Transport: Google Drive (appDataFolder) — same backend, different payload format.
 * The payload format changes from a single large JSON blob to a delta envelope.
 */

import { ChangeJournal, type EntityType, type JournalEntry } from './change-journal';
import { ConflictResolver, type DeltaChange } from './conflict-resolver';
import { encryptValue, decryptValue } from '../../security/app-key';
import { pullFromDrive, pushToDrive, getSyncRevision, SyncConflictError } from '../google-drive-sync';
import { getDb } from '../../db/database';
import type { Bookmark, HistoryEntry, PasswordEntry, TabGroup } from '../../../shared/tab-types';

export interface DeltaEnvelope {
  version: number;
  deviceId: string;
  timestamp: number;
  /** The revision this delta is based on (for conflict detection) */
  baseRevision: number;
  /** The latest revision after these changes */
  targetRevision: number;
  /** Array of changes */
  changes: DeltaChange[];
}

export interface SyncResult {
  success: boolean;
  pushed: number;
  pulled: number;
  conflicts: number;
  errors: string[];
  durationMs: number;
}

export interface SyncState {
  lastSyncRevision: number;
  lastSyncTimestamp: number;
  deviceId: string;
  pendingChanges: number;
}

export class DeltaSyncEngine {
  private journal: ChangeJournal;
  private resolver: ConflictResolver;
  private deviceId: string;
  private profileId: string;

  constructor(profileId: string = 'default') {
    this.profileId = profileId;
    this.deviceId = process.env.COMPUTERNAME || 'unknown-device';
    this.journal = new ChangeJournal(this.deviceId);
    this.resolver = new ConflictResolver();
  }

  /**
   * Initialize the delta sync engine.
   */
  initialize(): void {
    this.journal.initialize();
    this.initializeSyncState();
    console.log('[delta-sync] initialized for profile', this.profileId);
  }

  /**
   * Perform a full sync cycle: push local deltas, pull remote deltas, merge.
   */
  async performSync(): Promise<SyncResult> {
    const start = Date.now();
    const errors: string[] = [];
    let pushed = 0;
    let pulled = 0;
    let conflicts = 0;

    try {
      // 2. Pull remote deltas FIRST to build the updated array
      const remoteData = await pullFromDrive(this.profileId);
      // Revision of the remote file we are basing our merge on. Used as a
      // compare-and-swap token at push time to detect concurrent writes.
      const baseRevision = await getSyncRevision(this.profileId);
      let remoteEnvelopes: DeltaEnvelope[] = [];

      if (remoteData) {
        try {
          const decrypted = decryptValue(remoteData);
          const parsed = JSON.parse(decrypted);
          // Handle migration from single envelope to array of envelopes
          remoteEnvelopes = Array.isArray(parsed) ? parsed : [parsed];

          for (const remoteEnvelope of remoteEnvelopes) {
            // Don't process our own changes
            if (remoteEnvelope.deviceId !== this.deviceId) {
              const remoteChanges = remoteEnvelope.changes;

              // Detect conflicts
              const localPending = this.journal.getUnsynced();
              if (localPending.length > 0 && remoteChanges.length > 0) {
                const localDeltas = localPending.map(this.entryToDelta);
                const conflictResults = this.resolver.resolveBatch(localDeltas, remoteChanges);
                const conflictCount = conflictResults.filter(r => r.conflicts.length > 0).length;
                conflicts += conflictCount;

                if (conflictCount > 0) {
                  console.log(`[delta-sync] resolved ${conflictCount} conflicts`);
                }
              }

              // Apply remote changes
              for (const change of remoteChanges) {
                try {
                  this.applyRemoteChange(change);
                  pulled++;
                } catch (err) {
                  errors.push(`Failed to apply ${change.entityType}:${change.entityId}: ${err}`);
                }
              }
            }
          }
        } catch (err) {
          // Legacy full-blob format — migrate
          console.warn('[delta-sync] received legacy format or decryption failed, starting fresh journal');
          errors.push('Legacy sync format detected — full migration needed');
        }
      }

      // 3. Push local deltas by appending to the remote array
      const localChanges = this.journal.getUnsynced();
      if (localChanges.length > 0) {
        const envelope = this.buildEnvelope(localChanges);
        remoteEnvelopes.push(envelope);

        // Keep only the last 50 envelopes to prevent infinite file growth
        if (remoteEnvelopes.length > 50) {
          remoteEnvelopes = remoteEnvelopes.slice(remoteEnvelopes.length - 50);
        }

        const encrypted = encryptValue(JSON.stringify(remoteEnvelopes));
        try {
          await pushToDrive(this.profileId, encrypted, { expectedRevision: baseRevision });
          // Only mark synced once the push actually landed without a concurrent
          // overwrite — otherwise these changes stay pending and retry next cycle.
          this.journal.markSynced(localChanges.map(c => c.id));
          pushed = localChanges.length;
          console.log(`[delta-sync] pushed ${pushed} changes`);
        } catch (err) {
          if (err instanceof SyncConflictError) {
            // Another device wrote concurrently. Keep our changes unsynced; the
            // next cycle re-pulls their changes and re-pushes ours. No data loss.
            errors.push('sync conflict: remote changed during cycle — retrying next cycle');
            console.warn('[delta-sync] push conflict — deferring local changes to next cycle');
          } else {
            throw err;
          }
        }
      }

      // 6. Update sync state
      this.updateSyncState();

      // 7. Compact journal periodically
      if (Math.random() < 0.1) { // ~10% chance each sync
        this.journal.compact();
      }

    } catch (err) {
      errors.push(`Sync cycle failed: ${err}`);
      console.error('[delta-sync] sync cycle error:', err);
    }

    const durationMs = Date.now() - start;
    console.log(`[delta-sync] completed in ${durationMs}ms: pushed=${pushed}, pulled=${pulled}, conflicts=${conflicts}`);

    return {
      success: errors.length === 0,
      pushed,
      pulled,
      conflicts,
      errors,
      durationMs,
    };
  }

  /**
   * Record a local change for sync.
   */
  recordChange(entityType: EntityType, entityId: string, operation: 'create' | 'update' | 'delete', snapshot: any): void {
    this.journal.record(entityType, entityId, operation, snapshot);
  }

  /**
   * Get sync state.
   */
  getSyncState(): SyncState {
    try {
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'deltaSyncState' AND profile_id = ?").get(this.profileId) as { value: string } | undefined;
      if (row) return JSON.parse(row.value);
    } catch { /* ignore */ }
    return {
      lastSyncRevision: 0,
      lastSyncTimestamp: 0,
      deviceId: this.deviceId,
      pendingChanges: 0,
    };
  }

  /**
   * Get pending changes summary.
   */
  getPendingSummary(): { entityType: string; count: number }[] {
    return this.journal.getSummary().map(s => ({
      entityType: s.entityType,
      count: s.pendingCount,
    }));
  }

  // --- Private ---

  private buildEnvelope(changes: JournalEntry[]): DeltaEnvelope {
    const currentRev = this.journal.getCurrentRevision();
    const baseRev = this.getSyncState().lastSyncRevision;

    return {
      version: 2,
      deviceId: this.deviceId,
      timestamp: Date.now(),
      baseRevision: baseRev,
      targetRevision: currentRev,
      changes: changes.map(this.entryToDelta),
    };
  }

  private entryToDelta(entry: JournalEntry): DeltaChange {
    return {
      entityType: entry.entityType,
      entityId: entry.entityId,
      operation: entry.operation,
      snapshot: entry.snapshot ? JSON.parse(entry.snapshot) : null,
      timestamp: entry.timestamp,
      deviceId: entry.deviceId,
      revision: entry.revision,
    };
  }

  private applyRemoteChange(change: DeltaChange): void {
    const db = getDb();

    switch (change.entityType) {
      case 'bookmark':
        this.applyBookmarkChange(db, change);
        break;
      case 'history':
        this.applyHistoryChange(db, change);
        break;
      case 'password':
        this.applyPasswordChange(db, change);
        break;
      case 'setting':
        this.applySettingChange(db, change);
        break;
      case 'tab_group':
        this.applyTabGroupChange(db, change);
        break;
      case 'reading_list':
        this.applyReadingListChange(db, change);
        break;
    }
  }

  private applyBookmarkChange(db: any, change: DeltaChange): void {
    if (change.operation === 'delete') {
      db.prepare('DELETE FROM bookmarks WHERE url = ? AND profile_id = ?').run(change.entityId, this.profileId);
    } else if (change.snapshot) {
      const s = change.snapshot;
      db.prepare(`
        INSERT INTO bookmarks (url, title, favicon, folder, profile_id, created_at, position)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(url, profile_id) DO UPDATE SET
          title = excluded.title, favicon = excluded.favicon, folder = excluded.folder
      `).run(s.url, s.title, s.favicon, s.folder || 'Bookmarks bar', this.profileId, s.created_at || Date.now(), s.position || 0);
    }
  }

  private applyHistoryChange(db: any, change: DeltaChange): void {
    if (change.operation === 'delete') {
      db.prepare('DELETE FROM history WHERE url = ? AND profile_id = ?').run(change.entityId, this.profileId);
    } else if (change.snapshot) {
      const s = change.snapshot;
      db.prepare(`
        INSERT INTO history (url, title, favicon, visit_time, visit_count, profile_id)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(url, profile_id) DO UPDATE SET
          title = COALESCE(excluded.title, title),
          visit_time = MAX(excluded.visit_time, visit_time)
      `).run(s.url, s.title, s.favicon, s.visit_time, s.visit_count || 1, this.profileId);
    }
  }

  private applyPasswordChange(db: any, change: DeltaChange): void {
    if (change.operation === 'delete') {
      db.prepare('DELETE FROM passwords WHERE origin = ? AND username_value = ? AND profile_id = ?')
        .run(change.entityId.split('|')[0], change.entityId.split('|')[1] || '', this.profileId);
    } else if (change.snapshot) {
      const s = change.snapshot;
      db.prepare(`
        INSERT INTO passwords (origin, action_url, username_element, password_element, username_value, encrypted_password, display_name, avatar_url, profile_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(origin, profile_id) DO UPDATE SET
          encrypted_password = excluded.encrypted_password, updated_at = excluded.updated_at
      `).run(s.origin, s.action_url, s.username_element, s.password_element, s.username_value, s.encrypted_password, s.display_name, s.avatar_url, this.profileId, s.created_at, s.updated_at);
    }
  }

  private applySettingChange(db: any, change: DeltaChange): void {
    if (change.operation === 'delete') {
      db.prepare('DELETE FROM settings WHERE key = ? AND profile_id = ?').run(change.entityId, this.profileId);
    } else if (change.snapshot) {
      db.prepare(`
        INSERT INTO settings (key, value, profile_id) VALUES (?, ?, ?)
        ON CONFLICT(key, profile_id) DO UPDATE SET value = excluded.value
      `).run(change.entityId, JSON.stringify(change.snapshot.value), this.profileId);
    }
  }

  private applyTabGroupChange(db: any, change: DeltaChange): void {
    if (change.operation === 'delete') {
      db.prepare('DELETE FROM tab_groups WHERE id = ? AND profile_id = ?').run(change.entityId, this.profileId);
    } else if (change.snapshot) {
      const s = change.snapshot;
      db.prepare(`
        INSERT INTO tab_groups (id, title, color, collapsed, profile_id)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id, profile_id) DO UPDATE SET
          title = excluded.title, color = excluded.color, collapsed = excluded.collapsed
      `).run(s.id, s.title, s.color, s.collapsed ? 1 : 0, this.profileId);
    }
  }

  private applyReadingListChange(db: any, change: DeltaChange): void {
    if (change.operation === 'delete') {
      db.prepare('DELETE FROM reading_list WHERE url = ? AND profile_id = ?').run(change.entityId, this.profileId);
    } else if (change.snapshot) {
      const s = change.snapshot;
      db.prepare(`
        INSERT INTO reading_list (url, title, favicon, profile_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(url, profile_id) DO UPDATE SET
          title = excluded.title, favicon = excluded.favicon, updated_at = excluded.updated_at
      `).run(s.url, s.title, s.favicon, this.profileId, s.created_at, s.updated_at);
    }
  }

  private initializeSyncState(): void {
    try {
      getDb().exec(`
        CREATE TABLE IF NOT EXISTS delta_sync_state (
          profile_id TEXT NOT NULL,
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          PRIMARY KEY (profile_id, key)
        );
      `);
    } catch { /* table may already exist */ }
  }

  private updateSyncState(): void {
    const state: SyncState = {
      lastSyncRevision: this.journal.getCurrentRevision(),
      lastSyncTimestamp: Date.now(),
      deviceId: this.deviceId,
      pendingChanges: this.journal.getUnsynced().length,
    };
    try {
      getDb().prepare(`
        INSERT INTO settings (profile_id, key, value) VALUES (?, 'deltaSyncState', ?)
        ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
      `).run(this.profileId, JSON.stringify(state));
    } catch (err) {
      console.error('[delta-sync] failed to update sync state:', err);
    }
  }
}
