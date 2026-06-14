/**
 * Change Journal: tracks entity-level changes for delta sync.
 *
 * Each change is recorded as an operation in the journal.
 * Operations are compacted (merged) periodically to prevent unbounded growth.
 */

import { getDb } from '../../db/database';

export type EntityType = 'bookmark' | 'history' | 'password' | 'setting' | 'tab_group' | 'reading_list';
export type OperationType = 'create' | 'update' | 'delete';

export interface JournalEntry {
  id: number;
  entityType: EntityType;
  entityId: string;
  operation: OperationType;
  /** JSON-serialized entity state at time of change (null for deletes) */
  snapshot: string | null;
  /** Timestamp of the change */
  timestamp: number;
  /** Device that made the change */
  deviceId: string;
  /** Whether this entry has been synced */
  synced: boolean;
  /** Revision number (monotonically increasing) */
  revision: number;
}

export interface JournalSummary {
  entityType: EntityType;
  pendingCount: number;
  lastRevision: number;
}

export class ChangeJournal {
  private deviceId: string;

  constructor(deviceId: string) {
    this.deviceId = deviceId;
  }

  /**
   * Initialize the journal table if it doesn't exist.
   */
  initialize(): void {
    try {
      getDb().exec(`
        CREATE TABLE IF NOT EXISTS sync_journal (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          operation TEXT NOT NULL,
          snapshot TEXT,
          timestamp INTEGER NOT NULL,
          device_id TEXT NOT NULL,
          synced BOOLEAN DEFAULT 0,
          revision INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sync_journal_entity ON sync_journal(entity_type, entity_id);
        CREATE INDEX IF NOT EXISTS idx_sync_journal_synced ON sync_journal(synced, entity_type);
        CREATE INDEX IF NOT EXISTS idx_sync_journal_revision ON sync_journal(revision);
      `);
    } catch (err) {
      console.error('[sync-journal] initialization failed:', err);
    }
  }

  /**
   * Record a change in the journal.
   */
  record(entityType: EntityType, entityId: string, operation: OperationType, snapshot: any | null): void {
    try {
      const nextRev = this.nextRevision();
      getDb().prepare(`
        INSERT INTO sync_journal (entity_type, entity_id, operation, snapshot, timestamp, device_id, synced, revision)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
      `).run(
        entityType,
        entityId,
        operation,
        snapshot ? JSON.stringify(snapshot) : null,
        Date.now(),
        this.deviceId,
        nextRev,
      );
    } catch (err) {
      console.error('[sync-journal] record failed:', err);
    }
  }

  /**
   * Get all unsynced entries, optionally filtered by entity type.
   */
  getUnsynced(entityType?: EntityType): JournalEntry[] {
    try {
      const sql = entityType
        ? 'SELECT * FROM sync_journal WHERE synced = 0 AND entity_type = ? ORDER BY revision ASC'
        : 'SELECT * FROM sync_journal WHERE synced = 0 ORDER BY revision ASC';
      const rows = entityType
        ? getDb().prepare(sql).all(entityType)
        : getDb().prepare(sql).all();
      return (rows as any[]).map(this.rowToEntry);
    } catch {
      return [];
    }
  }

  /**
   * Get entries since a given revision (for incremental pull).
   */
  getSinceRevision(revision: number, entityType?: EntityType): JournalEntry[] {
    try {
      const sql = entityType
        ? 'SELECT * FROM sync_journal WHERE revision > ? AND entity_type = ? ORDER BY revision ASC'
        : 'SELECT * FROM sync_journal WHERE revision > ? ORDER BY revision ASC';
      const rows = entityType
        ? getDb().prepare(sql).all(revision, entityType)
        : getDb().prepare(sql).all(revision);
      return (rows as any[]).map(this.rowToEntry);
    } catch {
      return [];
    }
  }

  /**
   * Mark entries as synced.
   */
  markSynced(entryIds: number[]): void {
    if (entryIds.length === 0) return;
    try {
      const placeholders = entryIds.map(() => '?').join(',');
      getDb().prepare(`UPDATE sync_journal SET synced = 1 WHERE id IN (${placeholders})`).run(...entryIds);
    } catch (err) {
      console.error('[sync-journal] markSynced failed:', err);
    }
  }

  /**
   * Get summary of pending changes per entity type.
   */
  getSummary(): JournalSummary[] {
    try {
      const rows = getDb().prepare(`
        SELECT entity_type, COUNT(*) as pending_count, MAX(revision) as last_revision
        FROM sync_journal WHERE synced = 0
        GROUP BY entity_type
      `).all() as any[];
      return rows.map(r => ({
        entityType: r.entity_type,
        pendingCount: r.pending_count,
        lastRevision: r.last_revision,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Get the current revision number.
   */
  getCurrentRevision(): number {
    try {
      const row = getDb().prepare('SELECT MAX(revision) as max_rev FROM sync_journal').get() as any;
      return row?.max_rev || 0;
    } catch {
      return 0;
    }
  }

  /**
   * Compact the journal: merge multiple operations on the same entity into one.
   * This prevents the journal from growing unboundedly.
   */
  compact(): number {
    try {
      // Find entities with multiple unsynced entries
      const duplicates = getDb().prepare(`
        SELECT entity_type, entity_id, COUNT(*) as cnt
        FROM sync_journal WHERE synced = 0
        GROUP BY entity_type, entity_id
        HAVING cnt > 1
      `).all() as any[];

      let compacted = 0;
      for (const dup of duplicates) {
        // Get all entries for this entity, ordered by revision
        const entries = getDb().prepare(`
          SELECT * FROM sync_journal
          WHERE entity_type = ? AND entity_id = ? AND synced = 0
          ORDER BY revision ASC
        `).all(dup.entity_type, dup.entity_id) as any[];

        if (entries.length <= 1) continue;

        // Keep only the latest entry; delete the rest
        const latest = entries[entries.length - 1];
        const oldIds = entries.slice(0, -1).map((e: any) => e.id);

        if (oldIds.length > 0) {
          const placeholders = oldIds.map(() => '?').join(',');
          getDb().prepare(`DELETE FROM sync_journal WHERE id IN (${placeholders})`).run(...oldIds);
          compacted += oldIds.length;
        }
      }

      // Also delete old synced entries (older than 7 days)
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const deleted = getDb().prepare('DELETE FROM sync_journal WHERE synced = 1 AND timestamp < ?').run(cutoff);
      compacted += deleted.changes;

      console.log(`[sync-journal] compacted ${compacted} entries`);
      return compacted;
    } catch (err) {
      console.error('[sync-journal] compact failed:', err);
      return 0;
    }
  }

  /**
   * Clear all journal entries.
   */
  clear(): void {
    try {
      getDb().prepare('DELETE FROM sync_journal').run();
    } catch (err) {
      console.error('[sync-journal] clear failed:', err);
    }
  }

  private nextRevision(): number {
    try {
      const row = getDb().prepare('SELECT MAX(revision) as max_rev FROM sync_journal').get() as any;
      return (row?.max_rev || 0) + 1;
    } catch {
      return 1;
    }
  }

  private rowToEntry(row: any): JournalEntry {
    return {
      id: row.id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      operation: row.operation,
      snapshot: row.snapshot,
      timestamp: row.timestamp,
      deviceId: row.device_id,
      synced: Boolean(row.synced),
      revision: row.revision,
    };
  }
}
