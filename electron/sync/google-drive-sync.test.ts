import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../google-oauth', () => ({
  getValidAccessToken: vi.fn().mockResolvedValue('token'),
}));

import { pushToDrive, getSyncRevision, SyncConflictError } from './google-drive-sync';

// Remote file currently at revision 'rev2'.
function installFetch() {
  const calls = { upload: 0, list: 0 };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = String(url);
    if (u.includes('/upload/')) {
      calls.upload++;
      return { ok: true, json: async () => ({ id: 'f1' }), text: async () => '' } as any;
    }
    calls.list++;
    return {
      ok: true,
      json: async () => ({ files: [{ id: 'f1', name: 'chrome-clone-sync-v1.json', createdTime: 't', modifiedTime: 'm', headRevisionId: 'rev2' }] }),
    } as any;
  }));
  return calls;
}

describe('google-drive-sync compare-and-swap', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads the current remote revision', async () => {
    installFetch();
    expect(await getSyncRevision('default')).toBe('rev2');
  });

  it('aborts the push without overwriting when the remote revision changed', async () => {
    const calls = installFetch();
    await expect(pushToDrive('default', 'payload', { expectedRevision: 'rev1' })).rejects.toBeInstanceOf(SyncConflictError);
    expect(calls.upload).toBe(0); // never wrote
  });

  it('writes when the expected revision still matches', async () => {
    const calls = installFetch();
    await pushToDrive('default', 'payload', { expectedRevision: 'rev2' });
    expect(calls.upload).toBe(1);
  });

  it('still writes when no expected revision is supplied (first push / legacy)', async () => {
    const calls = installFetch();
    await pushToDrive('default', 'payload');
    expect(calls.upload).toBe(1);
  });
});
