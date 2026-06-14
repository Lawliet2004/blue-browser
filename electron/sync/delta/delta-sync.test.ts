import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConflictResolver } from './conflict-resolver';
import type { DeltaChange } from './conflict-resolver';

// Mock database
vi.mock('../../db/database', () => ({
  getDb: vi.fn().mockReturnValue({
    exec: vi.fn(),
    prepare: vi.fn().mockReturnValue({
      get: vi.fn(),
      all: vi.fn().mockReturnValue([]),
      run: vi.fn(),
    }),
  }),
}));

vi.mock('../../security/app-key', () => ({
  encryptValue: vi.fn().mockReturnValue('encrypted'),
  decryptValue: vi.fn().mockReturnValue('decrypted'),
}));

vi.mock('../google-drive-sync', () => ({
  pullFromDrive: vi.fn().mockResolvedValue(null),
  pushToDrive: vi.fn().mockResolvedValue(undefined),
}));

describe('ConflictResolver', () => {
  let resolver: ConflictResolver;

  beforeEach(() => {
    resolver = new ConflictResolver();
  });

  it('resolves delete vs update in favor of delete', () => {
    const local: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'delete',
      snapshot: null,
      timestamp: 1000,
      deviceId: 'device1',
      revision: 1,
    };
    const remote: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'update',
      snapshot: { url: 'http://example.com', title: 'Updated' },
      timestamp: 2000,
      deviceId: 'device2',
      revision: 2,
    };

    const result = resolver.resolve(local, remote);
    expect(result.strategy).toBe('delete-wins');
    expect(result.resolved.operation).toBe('delete');
  });

  it('resolves update vs delete in favor of remote delete', () => {
    const local: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'update',
      snapshot: { url: 'http://example.com', title: 'Local' },
      timestamp: 1000,
      deviceId: 'device1',
      revision: 1,
    };
    const remote: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'delete',
      snapshot: null,
      timestamp: 2000,
      deviceId: 'device2',
      revision: 2,
    };

    const result = resolver.resolve(local, remote);
    expect(result.strategy).toBe('delete-wins');
    expect(result.resolved.operation).toBe('delete');
  });

  it('merges two updates with no field conflicts', () => {
    const local: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'update',
      snapshot: { url: 'http://example.com', title: 'Local Title' },
      timestamp: 1000,
      deviceId: 'device1',
      revision: 1,
    };
    const remote: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'update',
      snapshot: { url: 'http://example.com', folder: 'New Folder' },
      timestamp: 2000,
      deviceId: 'device2',
      revision: 2,
    };

    const result = resolver.resolve(local, remote);
    expect(result.resolved.snapshot.title).toBe('Local Title');
    expect(result.resolved.snapshot.folder).toBe('New Folder');
  });

  it('detects field-level conflicts and uses last-write-wins', () => {
    const local: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'update',
      snapshot: { url: 'http://example.com', title: 'Local Title' },
      timestamp: 1000,
      deviceId: 'device1',
      revision: 1,
    };
    const remote: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'update',
      snapshot: { url: 'http://example.com', title: 'Remote Title' },
      timestamp: 2000,
      deviceId: 'device2',
      revision: 2,
    };

    const result = resolver.resolve(local, remote);
    expect(result.strategy).toBe('merged');
    expect(result.conflicts).toContain('title');
    // Remote is newer (2000 > 1000), so remote wins
    expect(result.resolved.snapshot.title).toBe('Remote Title');
  });

  it('resolves both deleted with no conflict', () => {
    const local: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'delete',
      snapshot: null,
      timestamp: 1000,
      deviceId: 'device1',
      revision: 1,
    };
    const remote: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://example.com',
      operation: 'delete',
      snapshot: null,
      timestamp: 2000,
      deviceId: 'device2',
      revision: 2,
    };

    const result = resolver.resolve(local, remote);
    expect(result.conflicts).toHaveLength(0);
  });

  it('batch resolves multiple conflicts', () => {
    const locals: DeltaChange[] = [
      {
        entityType: 'bookmark',
        entityId: 'http://a.com',
        operation: 'update',
        snapshot: { title: 'A local' },
        timestamp: 1000,
        deviceId: 'device1',
        revision: 1,
      },
      {
        entityType: 'bookmark',
        entityId: 'http://b.com',
        operation: 'update',
        snapshot: { title: 'B local' },
        timestamp: 1000,
        deviceId: 'device1',
        revision: 2,
      },
    ];
    const remotes: DeltaChange[] = [
      {
        entityType: 'bookmark',
        entityId: 'http://a.com',
        operation: 'update',
        snapshot: { title: 'A remote' },
        timestamp: 2000,
        deviceId: 'device2',
        revision: 3,
      },
      {
        entityType: 'bookmark',
        entityId: 'http://b.com',
        operation: 'delete',
        snapshot: null,
        timestamp: 2000,
        deviceId: 'device2',
        revision: 4,
      },
    ];

    const results = resolver.resolveBatch(locals, remotes);
    expect(results).toHaveLength(2);
    expect(results[0].conflicts).toContain('title');
    expect(results[1].strategy).toBe('delete-wins');
  });

  it('handles create vs create merge', () => {
    const local: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://new.com',
      operation: 'create',
      snapshot: { url: 'http://new.com', title: 'Local Create', folder: 'Local' },
      timestamp: 1000,
      deviceId: 'device1',
      revision: 1,
    };
    const remote: DeltaChange = {
      entityType: 'bookmark',
      entityId: 'http://new.com',
      operation: 'create',
      snapshot: { url: 'http://new.com', title: 'Remote Create', favicon: 'icon.png' },
      timestamp: 2000,
      deviceId: 'device2',
      revision: 2,
    };

    const result = resolver.resolve(local, remote);
    expect(result.resolved.operation).toBe('create');
    // Title conflicts, remote is newer → remote wins
    expect(result.resolved.snapshot.title).toBe('Remote Create');
    // Folder only in local
    expect(result.resolved.snapshot.folder).toBe('Local');
    // Favicon only in remote
    expect(result.resolved.snapshot.favicon).toBe('icon.png');
  });
});
