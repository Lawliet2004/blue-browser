/**
 * Extensions database manager unit tests.
 *
 * We fully mock `./database` with an in-memory Map-backed store so the tests
 * run inside Vitest (Node 22) without loading the Electron-compiled
 * better-sqlite3 native addon (which targets a different NODE_MODULE_VERSION).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// In-memory store that mimics the better-sqlite3 Database API surface used by
// the extensions module.
// ---------------------------------------------------------------------------

const { mockGetDb } = vi.hoisted(() => {
  const store = new Map<string, { id: string; path: string; name: string; version: string }>();

  const db = {
    prepare: (sql: string) => ({
      run: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.startsWith('insert or replace')) {
          const [profileId, id, path, name, version] = args;
          store.set(id, { id, path, name, version });
        } else if (s.startsWith('delete')) {
          const [id, profileId] = args;
          store.delete(id);
        }
      },
      all: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.startsWith('select')) {
          // const [profileId] = args;
          return Array.from(store.values());
        }
        return Array.from(store.values());
      },
    }),
  };

  return { mockGetDb: vi.fn(() => db) };
});

vi.mock('./database', () => ({
  getDb: mockGetDb,
  initDatabase: vi.fn(),
  closeDatabase: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Also mock Electron (extensions.ts doesn't use it, but it's a transitive dep)
// ---------------------------------------------------------------------------
vi.mock('electron', () => ({
  app: { getPath: vi.fn().mockReturnValue('/tmp/test') },
}));

// ---------------------------------------------------------------------------
// SUT
// ---------------------------------------------------------------------------
import {
  addExtensionEntry,
  removeExtensionEntry,
  getAllExtensionsFromDb,
  type ExtensionEntry,
} from './extensions';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeEntry(overrides: Partial<ExtensionEntry> = {}): ExtensionEntry {
  return {
    id: 'ext_test_001',
    path: '/path/to/extension',
    name: 'Test Extension',
    version: '1.0.0',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('extensions DB manager', () => {
  beforeEach(() => {
    // Reset the in-memory store between tests by clearing via the mock
    mockGetDb().prepare('').all();
    // Actually clear the store by re-invoking the hoisted reset logic
    // Since we can't directly clear the Map, we use removeExtensionEntry to
    // clean up individually, or re-create via getAllExtensionsFromDb.
    const all = getAllExtensionsFromDb('default');
    all.forEach((e) => removeExtensionEntry('default', e.id));
  });

  it('starts with an empty list', () => {
    expect(getAllExtensionsFromDb('default')).toEqual([]);
  });

  it('addExtensionEntry inserts a record', () => {
    const entry = makeEntry();
    addExtensionEntry('default', entry);
    const all = getAllExtensionsFromDb('default');
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      id: 'ext_test_001',
      name: 'Test Extension',
      version: '1.0.0',
      path: '/path/to/extension',
    });
  });

  it('addExtensionEntry uses INSERT OR REPLACE (upsert)', () => {
    const entry = makeEntry();
    addExtensionEntry('default', entry);
    const updated = { ...entry, name: 'Updated Extension', version: '2.0.0' };
    addExtensionEntry('default', updated);
    const all = getAllExtensionsFromDb('default');
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe('Updated Extension');
    expect(all[0].version).toBe('2.0.0');
  });

  it('addExtensionEntry stores path correctly', () => {
    const entry = makeEntry({ path: '/custom/path/extension' });
    addExtensionEntry('default', entry);
    const all = getAllExtensionsFromDb('default');
    expect(all[0].path).toBe('/custom/path/extension');
  });

  it('removeExtensionEntry deletes the correct record', () => {
    addExtensionEntry('default', makeEntry({ id: 'ext_a', name: 'Ext A' }));
    addExtensionEntry('default', makeEntry({ id: 'ext_b', name: 'Ext B' }));
    expect(getAllExtensionsFromDb('default')).toHaveLength(2);
    removeExtensionEntry('default', 'ext_a');
    const remaining = getAllExtensionsFromDb('default');
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('ext_b');
  });

  it('removeExtensionEntry is a no-op for unknown ids', () => {
    addExtensionEntry('default', makeEntry({ id: 'ext_keep' }));
    removeExtensionEntry('default', 'ext_does_not_exist');
    expect(getAllExtensionsFromDb('default')).toHaveLength(1);
  });

  it('getAllExtensionsFromDb returns all rows', () => {
    const entries: ExtensionEntry[] = [
      makeEntry({ id: 'ext_1', name: 'One' }),
      makeEntry({ id: 'ext_2', name: 'Two' }),
      makeEntry({ id: 'ext_3', name: 'Three' }),
    ];
    entries.forEach(e => addExtensionEntry('default', e));
    const all = getAllExtensionsFromDb('default');
    expect(all).toHaveLength(3);
    const ids = all.map((e) => e.id);
    expect(ids).toContain('ext_1');
    expect(ids).toContain('ext_2');
    expect(ids).toContain('ext_3');
  });

  it('handles sequential removes without error', () => {
    addExtensionEntry('default', makeEntry({ id: 'ext_tmp' }));
    removeExtensionEntry('default', 'ext_tmp');
    expect(() => removeExtensionEntry('default', 'ext_tmp')).not.toThrow();
    expect(getAllExtensionsFromDb('default')).toHaveLength(0);
  });
});
