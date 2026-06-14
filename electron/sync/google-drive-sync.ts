import { getValidAccessToken } from '../google-oauth';

const SYNC_FILE_NAME = 'chrome-clone-sync-v1.json';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';

interface AppDataFile {
  id: string;
  name: string;
  createdTime: string;
  modifiedTime: string;
  headRevisionId?: string;
}

/** Thrown when the remote sync file changed since we last pulled it (lost-update guard). */
export class SyncConflictError extends Error {
  constructor() {
    super('Remote sync file changed since last pull');
    this.name = 'SyncConflictError';
  }
}

/** Opaque revision string identifying the current remote file content. */
function revisionOf(file: AppDataFile | null): string | null {
  if (!file) return null;
  return file.headRevisionId ?? file.modifiedTime ?? null;
}

async function driveFetch(accessToken: string, path: string, options: RequestInit = {}): Promise<any> {
  const resp = await fetch(`${DRIVE_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Drive API error ${resp.status}: ${text}`);
  }
  return resp.json();
}

async function findSyncFile(accessToken: string): Promise<AppDataFile | null> {
  const data = await driveFetch(
    accessToken,
    `/files?spaces=appDataFolder&q=name='${encodeURIComponent(SYNC_FILE_NAME)}'&fields=files(id,name,createdTime,modifiedTime,headRevisionId)`,
  );
  if (data.files && data.files.length > 0) {
    return data.files[0];
  }
  return null;
}

export async function pullFromDrive(profileId: string): Promise<string | null> {
  const token = await getValidAccessToken(profileId);
  if (!token) return null;

  const file = await findSyncFile(token);
  if (!file) return null;

  const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) return null;

  return resp.text();
}

export async function pushToDrive(profileId: string, payload: string, opts?: { expectedRevision?: string | null }): Promise<void> {
  const token = await getValidAccessToken(profileId);
  if (!token) return;

  const file = await findSyncFile(token);

  // Optimistic concurrency: if the caller pulled at a known revision and the
  // remote file has since changed (another device wrote), abort instead of
  // blindly overwriting. The caller keeps its pending changes and retries
  // next cycle after re-pulling — preventing the lost-update data loss.
  if (file && opts && opts.expectedRevision !== undefined && opts.expectedRevision !== null) {
    if (revisionOf(file) !== opts.expectedRevision) {
      throw new SyncConflictError();
    }
  }

  if (file) {
    const boundary = 'boundary_' + Date.now().toString(36);
    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify({}),
      `--${boundary}`,
      'Content-Type: application/json',
      '',
      payload,
      `--${boundary}--`,
    ].join('\r\n');

    const resp = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${file.id}?uploadType=multipart`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Drive upload error ${resp.status}: ${text}`);
    }
  } else {
    const boundary = 'boundary_' + Date.now().toString(36);
    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify({ name: SYNC_FILE_NAME, parents: ['appDataFolder'] }),
      `--${boundary}`,
      'Content-Type: application/json',
      '',
      payload,
      `--${boundary}--`,
    ].join('\r\n');

    const resp = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Drive upload error ${resp.status}: ${text}`);
    }
  }
}

export async function deleteFromDrive(profileId: string): Promise<void> {
  const token = await getValidAccessToken(profileId);
  if (!token) return;

  const file = await findSyncFile(token);
  if (file) {
    await driveFetch(token, `/files/${file.id}`, { method: 'DELETE' });
  }
}

/** Current revision of the remote sync file, or null if absent — used for the CAS push. */
export async function getSyncRevision(profileId: string): Promise<string | null> {
  const token = await getValidAccessToken(profileId);
  if (!token) return null;
  return revisionOf(await findSyncFile(token));
}
