/**
 * Delta sync module — public API surface.
 */
export { DeltaSyncEngine } from './delta-sync-engine';
export type { DeltaEnvelope, SyncResult, SyncState } from './delta-sync-engine';
export { ChangeJournal } from './change-journal';
export type { EntityType, JournalEntry, JournalSummary, OperationType } from './change-journal';
export { ConflictResolver } from './conflict-resolver';
export type { DeltaChange, ConflictResult } from './conflict-resolver';
