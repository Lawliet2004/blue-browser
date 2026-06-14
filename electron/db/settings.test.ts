import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetDb, store, deletedProfiles } = vi.hoisted(() => {
  const store = new Map<string, { profile_id: string; key: string; value: string }>();
  const deletedProfiles = new Set<string>();

  const db = {
    prepare: (sql: string) => {
      const s = sql.trim().toLowerCase();
      return {
        all: (...args: any[]) => {
          if (s.includes('select distinct profile_id')) {
            const profiles = new Set(Array.from(store.values()).map(x => x.profile_id));
            return Array.from(profiles).map(pid => ({ profile_id: pid }));
          }
          if (s.includes('select key, value')) {
            const profileId = args[0];
            return Array.from(store.values())
              .filter(x => x.profile_id === profileId)
              .map(x => ({ key: x.key, value: x.value }));
          }
          return [];
        },
        get: (...args: any[]) => {
          if (s.includes('select value from settings')) {
            const [key, profileId] = args;
            const item = Array.from(store.values()).find(x => x.profile_id === profileId && x.key === key);
            return item ? { value: item.value } : undefined;
          }
          return null;
        },
        run: (...args: any[]) => {
          if (s.includes('insert into settings') || s.includes('insert or ignore')) {
            const [profileId, key, valueJson] = args;
            const keyStr = `${profileId}::${key}`;
            store.set(keyStr, { profile_id: profileId, key, value: valueJson });
          } else if (s.includes('delete from settings')) {
            const [profileId] = args;
            for (const key of store.keys()) {
              if (key.startsWith(`${profileId}::`)) {
                store.delete(key);
              }
            }
            deletedProfiles.add(profileId);
          } else if (s.includes('delete from')) {
            const [profileId] = args;
            deletedProfiles.add(profileId);
          }
        }
      };
    },
    transaction: (fn: Function) => {
      return fn;
    }
  };

  return { mockGetDb: vi.fn(() => db), store, deletedProfiles };
});

vi.mock('./database', () => ({
  getDb: mockGetDb,
  initDatabase: vi.fn(),
  closeDatabase: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { getPath: vi.fn().mockReturnValue('/tmp/test'), getName: vi.fn().mockReturnValue('chrome-clone-test') },
  safeStorage: { isEncryptionAvailable: () => false },
}));

import { getAllSettings, setSetting, deleteProfileData, getSafeBrowsingApiKey } from './settings';
import { DEFAULT_SETTINGS, type AppSettings } from '../../shared/settings-types';

describe('Settings Database Operations', () => {
  beforeEach(() => {
    store.clear();
    deletedProfiles.clear();
  });

  it('should set and get settings', () => {
    setSetting('default', 'theme', 'dark');
    const settings = getAllSettings('default');
    expect(settings.theme).toBe('dark');
  });

  it('should synchronize profiles list across profiles', () => {
    // Seed some other profile setting first so there is another profile in settings table
    setSetting('profile-1', 'theme', 'light');
    setSetting('default', 'theme', 'dark');

    const profilesList = [
      { id: 'default', name: 'Person 1', isSyncEnabled: false },
      { id: 'profile-1', name: 'Person 2', isSyncEnabled: false }
    ];

    setSetting('default', 'profiles', profilesList);

    // Verify it is saved in default profile
    const defaultSettings = getAllSettings('default');
    expect(defaultSettings.profiles).toEqual(profilesList);

    // Verify it is saved in profile-1 as well
    const profile1Settings = getAllSettings('profile-1');
    expect(profile1Settings.profiles).toEqual(profilesList);
  });

  it('should delete profile data', () => {
    setSetting('profile-to-delete', 'theme', 'light');
    expect(getAllSettings('profile-to-delete').theme).toBe('light');

    deleteProfileData('profile-to-delete');
    expect(deletedProfiles.has('profile-to-delete')).toBe(true);
    expect(getAllSettings('profile-to-delete').theme).toBe('system'); // Reverts to default since it is deleted
  });
});


const MASK = '••••••••';

/**
 * Produce a probe value that is meaningfully DIFFERENT from the default, so a
 * silent no-op in setSetting/getAllSettings is detected (writing the default
 * back would pass even if persistence were broken, because getAllSettings
 * merges DEFAULT_SETTINGS for missing keys).
 */
function probeFor(key: keyof AppSettings, def: unknown): { write: unknown; expect: unknown } {
  if (key === 'aiApiKey' || key === 'safeBrowsingApiKey') return { write: 'probe-secret', expect: MASK };
  if (key === 'profiles') {
    const v = [{ id: 'default', name: 'Probe', isSyncEnabled: true }];
    return { write: v, expect: v };
  }
  if (typeof def === 'boolean') return { write: !def, expect: !def };
  if (typeof def === 'number') return { write: def + 1, expect: def + 1 };
  if (typeof def === 'string') return { write: `${def}_probe`, expect: `${def}_probe` };
  if (Array.isArray(def)) {
    const v = def.length === 0 ? ['__probe__'] : [];
    return { write: v, expect: v };
  }
  if (def && typeof def === 'object') return { write: { __probe__: true }, expect: { __probe__: true } };
  return { write: def, expect: def };
}

describe('Settings round-trip audit (all keys)', () => {
  beforeEach(() => {
    store.clear();
    deletedProfiles.clear();
  });

  it('persists and reads back every AppSettings key', () => {
    const failures: string[] = [];
    const keys = Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[];
    for (const key of keys) {
      const { write, expect: exp } = probeFor(key, (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[key]);
      setSetting('default', key, write as never);
      const got = (getAllSettings('default') as unknown as Record<string, unknown>)[key];
      if (JSON.stringify(got) !== JSON.stringify(exp)) {
        failures.push(`${key}: expected ${JSON.stringify(exp)} got ${JSON.stringify(got)}`);
      }
    }
    if (failures.length) console.error('[settings-audit] non-round-tripping keys:\n' + failures.join('\n'));
    expect(failures).toEqual([]);
    // Sanity: the audit actually covered the full surface.
    expect(keys.length).toBeGreaterThan(50);
  });
});

describe('Secret redaction in getAllSettings', () => {
  beforeEach(() => {
    store.clear();
    deletedProfiles.clear();
  });

  it('masks safeBrowsingApiKey to the renderer but keeps the real key for main', () => {
    setSetting('default', 'safeBrowsingApiKey', 'sb-real-secret');
    expect(getAllSettings('default').safeBrowsingApiKey).toBe('••••••••');
    expect(getSafeBrowsingApiKey('default')).toBe('sb-real-secret');
  });

  it('does not overwrite the real safeBrowsingApiKey when the mask is saved back', () => {
    setSetting('default', 'safeBrowsingApiKey', 'sb-real-secret');
    setSetting('default', 'safeBrowsingApiKey', '••••••••'); // UI re-saving the masked value
    expect(getSafeBrowsingApiKey('default')).toBe('sb-real-secret');
  });

  it('never exposes googleTokens to the renderer settings object', () => {
    store.set('default::googleTokens', {
      profile_id: 'default',
      key: 'googleTokens',
      value: JSON.stringify({ accessToken: 'a', refreshToken: 'r', expiry: 1 }),
    });
    expect((getAllSettings('default') as unknown as Record<string, unknown>).googleTokens).toBeUndefined();
  });
});
