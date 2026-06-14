import { BrowserWindow, app } from 'electron';
import https from 'node:https';
import { getDb } from './db/database';

const GOOGLE_CLIENT_ID = '893646215890-ks68qc3au7n5dpvb8b9lp14r74qgl0tv.apps.googleusercontent.com';
const REDIRECT_URI = 'http://localhost/chrome-clone-oauth-callback';
const SCOPES = [
  'openid',
  'profile',
  'email',
  'https://www.googleapis.com/auth/drive.appdata',
];

export interface GoogleAccountInfo {
  id: string;
  email: string;
  name: string;
  avatar: string;
}

export function getStoredGoogleToken(profileId: string): { accessToken: string; refreshToken: string; expiry: number } | null {
  try {
    const row = getDb().prepare("SELECT value FROM settings WHERE key = 'googleTokens' AND profile_id = ?").get(profileId) as { value: string } | undefined;
    if (row) return JSON.parse(row.value);
  } catch { /* ignore */ }
  return null;
}

export function getStoredGoogleAccount(profileId: string): GoogleAccountInfo | null {
  try {
    const row = getDb().prepare("SELECT value FROM settings WHERE key = 'googleAccount' AND profile_id = ?").get(profileId) as { value: string } | undefined;
    if (row) return JSON.parse(row.value);
  } catch { /* ignore */ }
  return null;
}

export function storeGoogleTokens(profileId: string, tokens: { accessToken: string; refreshToken: string; expiry: number }): void {
  getDb().prepare("INSERT INTO settings (profile_id, key, value) VALUES (?, 'googleTokens', ?) ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value").run(profileId, JSON.stringify(tokens));
}

export function storeGoogleAccount(profileId: string, info: GoogleAccountInfo): void {
  getDb().prepare("INSERT INTO settings (profile_id, key, value) VALUES (?, 'googleAccount', ?) ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value").run(profileId, JSON.stringify(info));
}

export function clearGoogleAuth(profileId: string): void {
  getDb().prepare("DELETE FROM settings WHERE key IN ('googleTokens', 'googleAccount') AND profile_id = ?").run(profileId);
}

export async function refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiry: number }> {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString();

    const req = https.request({
      hostname: 'oauth2.googleapis.com',
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      let data = '';
      res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) reject(new Error(json.error));
          else resolve({
            accessToken: json.access_token,
            expiry: Date.now() + (json.expires_in || 3600) * 1000,
          });
        } catch { reject(new Error('Failed to parse token response')); }
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

export async function getValidAccessToken(profileId: string): Promise<string | null> {
  const stored = getStoredGoogleToken(profileId);
  if (!stored) return null;

  if (Date.now() < stored.expiry - 60000) {
    return stored.accessToken;
  }

  try {
    const refreshed = await refreshAccessToken(stored.refreshToken);
    storeGoogleTokens(profileId, { ...refreshed, refreshToken: stored.refreshToken });
    return refreshed.accessToken;
  } catch {
    return stored.accessToken;
  }
}

export async function fetchGoogleProfile(accessToken: string): Promise<GoogleAccountInfo> {
  return new Promise((resolve, reject) => {
    https.get('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }, (res) => {
      let data = '';
      res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) reject(new Error(json.error));
          else resolve({
            id: json.id,
            email: json.email,
            name: json.name,
            avatar: json.picture,
          });
        } catch { reject(new Error('Failed to parse profile')); }
      });
      res.on('error', reject);
    }).on('error', reject);
  });
}

export function startGoogleOAuthFlow(parentWindow: BrowserWindow): Promise<{ code: string }> {
  return new Promise((resolve, reject) => {
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
    }).toString()}`;

    const authWin = new BrowserWindow({
      width: 600,
      height: 700,
      parent: parentWindow,
      modal: true,
      show: false,
      webPreferences: {
        sandbox: false,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    authWin.once('ready-to-show', () => authWin.show());

    authWin.webContents.on('will-redirect', (_event, url) => {
      if (url.startsWith(REDIRECT_URI)) {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        const error = parsed.searchParams.get('error');
        if (error) {
          authWin.close();
          reject(new Error(error));
        } else if (code) {
          authWin.close();
          resolve({ code });
        }
      }
    });

    authWin.webContents.on('will-navigate', (_event, url) => {
      if (url.startsWith(REDIRECT_URI)) {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        const error = parsed.searchParams.get('error');
        if (error) {
          authWin.close();
          reject(new Error(error));
        } else if (code) {
          authWin.close();
          resolve({ code });
        }
      }
    });

    authWin.on('closed', () => {
      reject(new Error('user-closed'));
    });

    authWin.loadURL(authUrl).catch((err) => {
      authWin.close();
      reject(err);
    });
  });
}

export async function exchangeCodeForTokens(code: string): Promise<{ accessToken: string; refreshToken: string; expiry: number }> {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      grant_type: 'authorization_code',
      code,
    }).toString();

    const req = https.request({
      hostname: 'oauth2.googleapis.com',
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      let data = '';
      res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) reject(new Error(json.error_description || json.error));
          else resolve({
            accessToken: json.access_token,
            refreshToken: json.refresh_token,
            expiry: Date.now() + (json.expires_in || 3600) * 1000,
          });
        } catch { reject(new Error('Failed to parse token response')); }
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}
