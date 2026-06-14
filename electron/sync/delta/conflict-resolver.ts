/**
 * Conflict Resolver: detects and resolves conflicts between local and remote changes.
 *
 * Conflict resolution strategy:
 *   1. If one side deleted and the other updated → delete wins (tombstone)
 *   2. If both updated → last-write-wins by timestamp (field-level merge where possible)
 *   3. If both created with same ID → merge fields, prefer newer values
 */

import type { EntityType } from './change-journal';

export interface DeltaChange {
  entityType: EntityType;
  entityId: string;
  operation: 'create' | 'update' | 'delete';
  snapshot: any | null;
  timestamp: number;
  deviceId: string;
  revision: number;
}

export interface ConflictResult {
  resolved: DeltaChange;
  strategy: 'local-wins' | 'remote-wins' | 'merged' | 'delete-wins';
  conflicts: string[]; // field names that had conflicts
}

export class ConflictResolver {
  /**
   * Resolve a conflict between a local and remote change to the same entity.
   */
  resolve(local: DeltaChange, remote: DeltaChange): ConflictResult {
    // Case 1: One side deleted
    if (local.operation === 'delete' && remote.operation !== 'delete') {
      return {
        resolved: { ...local },
        strategy: 'delete-wins',
        conflicts: ['existence'],
      };
    }
    if (remote.operation === 'delete' && local.operation !== 'delete') {
      return {
        resolved: { ...remote },
        strategy: 'delete-wins',
        conflicts: ['existence'],
      };
    }

    // Case 2: Both deleted — no conflict
    if (local.operation === 'delete' && remote.operation === 'delete') {
      return {
        resolved: { ...local },
        strategy: 'local-wins',
        conflicts: [],
      };
    }

    // Case 3: Both updated or created — merge
    if (local.snapshot && remote.snapshot) {
      const { merged, conflicts } = this.mergeSnapshots(local, remote);
      const winner = local.timestamp >= remote.timestamp ? 'local-wins' : 'remote-wins';
      return {
        resolved: {
          ...local,
          snapshot: merged,
          timestamp: Math.max(local.timestamp, remote.timestamp),
        },
        strategy: conflicts.length > 0 ? 'merged' : winner,
        conflicts,
      };
    }

    // Fallback: last-write-wins
    const winner = local.timestamp >= remote.timestamp ? local : remote;
    return {
      resolved: { ...winner },
      strategy: local.timestamp >= remote.timestamp ? 'local-wins' : 'remote-wins',
      conflicts: [],
    };
  }

  /**
   * Merge two snapshots field-by-field.
   * For each field, prefer the value from the more recent change.
   */
  private mergeSnapshots(local: DeltaChange, remote: DeltaChange): { merged: any; conflicts: string[] } {
    const localSnap = local.snapshot || {};
    const remoteSnap = remote.snapshot || {};
    const merged: any = {};
    const conflicts: string[] = [];

    // Collect all fields from both snapshots
    const allKeys = new Set([...Object.keys(localSnap), ...Object.keys(remoteSnap)]);

    for (const key of allKeys) {
      const localVal = localSnap[key];
      const remoteVal = remoteSnap[key];

      if (localVal === undefined) {
        // Only remote has this field
        merged[key] = remoteVal;
      } else if (remoteVal === undefined) {
        // Only local has this field
        merged[key] = localVal;
      } else if (JSON.stringify(localVal) === JSON.stringify(remoteVal)) {
        // Both have same value — no conflict
        merged[key] = localVal;
      } else {
        // Both have different values — conflict!
        conflicts.push(key);
        // Last-write-wins for this field
        if (local.timestamp >= remote.timestamp) {
          merged[key] = localVal;
        } else {
          merged[key] = remoteVal;
        }
      }
    }

    return { merged, conflicts };
  }

  /**
   * Batch resolve multiple conflicts.
   */
  resolveBatch(locals: DeltaChange[], remotes: DeltaChange[]): ConflictResult[] {
    const remoteMap = new Map<string, DeltaChange>();
    for (const r of remotes) {
      remoteMap.set(`${r.entityType}:${r.entityId}`, r);
    }

    const results: ConflictResult[] = [];
    for (const local of locals) {
      const key = `${local.entityType}:${local.entityId}`;
      const remote = remoteMap.get(key);
      if (remote) {
        results.push(this.resolve(local, remote));
      }
    }
    return results;
  }
}
