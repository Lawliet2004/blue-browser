import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetDb, mockStore } = vi.hoisted(() => {
  const store = new Map<number, any>();
  let autoIncrement = 1;

  const db = {
    prepare: (sql: string) => ({
      get: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.startsWith('insert into passkeys')) {
          const [profile_id, rp_id, user_id, user_name, user_display_name, credential_id, public_key, encrypted_private_key, created_at] = args;
          const id = autoIncrement++;
          const row = {
            id,
            rp_id,
            user_id,
            user_name,
            user_display_name,
            credential_id,
            public_key,
            encrypted_private_key,
            created_at,
            times_used: 0,
          };
          store.set(id, row);
          return row;
        }
        return undefined;
      },
      run: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.startsWith('delete from passkeys')) {
          const [profileId, id] = args;
          store.delete(id);
        } else if (s.startsWith('update passkeys')) {
          const [profileId, id] = args;
          const current = store.get(id);
          if (current) {
            current.times_used += 1;
          }
        }
      },
      all: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.includes('where profile_id = ? and rp_id = ?')) {
          const [profileId, rpId] = args;
          return Array.from(store.values()).filter(r => r.rp_id === rpId);
        }
        return Array.from(store.values());
      },
    }),
  };

  return { mockGetDb: vi.fn(() => db), mockStore: store };
});

vi.mock('./database', () => ({
  getDb: mockGetDb,
  initDatabase: vi.fn(),
  closeDatabase: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { getPath: vi.fn().mockReturnValue('/tmp/test') },
}));

// Mock app-key encryption/decryption
vi.mock('../security/app-key', () => ({
  encryptValue: vi.fn((val) => `enc_${val}`),
  decryptValue: vi.fn((val) => val.replace('enc_', '')),
}));

import { addPasskey, getPasskeysForRpId, getAllPasskeys, deletePasskey, incrementPasskeyTimesUsed } from './passkeys';

describe('passkeys db', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('inserts and lists passkeys', () => {
    const pk = addPasskey('default', {
      rpId: 'github.com',
      userId: 'user123',
      userName: 'john',
      userDisplayName: 'John Doe',
      credentialId: 'cred_id',
      publicKey: 'pub_key',
      privateKey: 'priv_key',
    });

    expect(pk.id).toBe(1);
    expect(pk.rpId).toBe('github.com');
    expect(pk.userName).toBe('john');

    const list = getAllPasskeys('default');
    expect(list.length).toBe(1);
    expect(list[0].rpId).toBe('github.com');
  });

  it('gets passkeys by RP ID and decrypts private key', () => {
    addPasskey('default', {
      rpId: 'github.com',
      userId: 'user123',
      userName: 'john',
      userDisplayName: 'John Doe',
      credentialId: 'cred_id',
      publicKey: 'pub_key',
      privateKey: 'priv_key',
    });

    const results = getPasskeysForRpId('default', 'github.com');
    expect(results.length).toBe(1);
    expect(results[0].privateKey).toBe('priv_key');
  });

  it('deletes passkeys', () => {
    const pk = addPasskey('default', {
      rpId: 'github.com',
      userId: 'user123',
      userName: 'john',
      userDisplayName: 'John Doe',
      credentialId: 'cred_id',
      publicKey: 'pub_key',
      privateKey: 'priv_key',
    });

    deletePasskey('default', pk.id);
    expect(getAllPasskeys('default').length).toBe(0);
  });
});
