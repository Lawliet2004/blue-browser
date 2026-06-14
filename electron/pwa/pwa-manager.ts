/**
 * PWA Manager: handles PWA lifecycle, manifest parsing, installation,
 * and window management.
 *
 * Architecture:
 *   - ManifestParser: fetches and parses web app manifests
 *   - PwaRegistry: tracks installed PWAs in SQLite
 *   - PwaLauncher: creates isolated PWA windows
 *   - IconManager: handles PWA icon downloading and caching
 *
 * Limitations in Electron:
 *   - OS-level registration (start menu, uninstall) is platform-dependent
 *   - Protocol handler registration requires app.setAsDefaultProtocolClient()
 *   - Service worker lifecycle is limited compared to full Chrome
 */

import { app, BrowserWindow, session, nativeImage, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import { getDb } from '../db/database';

export interface PwaManifest {
  name: string;
  shortName: string;
  description: string;
  startUrl: string;
  display: 'fullscreen' | 'standalone' | 'minimal-ui' | 'browser';
  orientation: string;
  themeColor: string;
  backgroundColor: string;
  icons: PwaIcon[];
  shortcuts: PwaShortcut[];
  categories: string[];
  lang: string;
  dir: 'ltr' | 'rtl' | 'auto';
  scope: string;
  relatedApplications: any[];
  preferRelatedApplications: boolean;
}

export interface PwaIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: 'any' | 'maskable' | 'monochrome';
}

export interface PwaShortcut {
  name: string;
  shortName: string;
  url: string;
  icons: PwaIcon[];
}

export interface InstalledPwa {
  id: string;
  name: string;
  shortName: string;
  description: string;
  startUrl: string;
  scope: string;
  display: string;
  themeColor: string;
  backgroundColor: string;
  iconPath: string;
  installOrigin: string;
  installedAt: number;
  lastLaunchAt: number;
  launchCount: number;
  profileId: string;
  protocolHandler: string | null;
  osRegistered: boolean;
  shortcuts: PwaShortcut[];
}

export class PwaManager {
  private profileId: string;
  private iconCacheDir: string;

  constructor(profileId: string = 'default') {
    this.profileId = profileId;
    this.iconCacheDir = path.join(app.getPath('userData'), 'pwa-icons');
    this.ensureIconCacheDir();
    this.initializeDb();
  }

  /**
   * Fetch and parse a web app manifest from a URL.
   */
  async fetchManifest(pageUrl: string): Promise<PwaManifest | null> {
    try {
      // Try to find manifest link in the page
      const manifestUrl = await this.discoverManifestUrl(pageUrl);
      if (!manifestUrl) return null;

      const response = await fetch(manifestUrl, {
        signal: AbortSignal.timeout(10000),
        headers: { 'Accept': 'application/manifest+json, application/json' },
      });

      if (!response.ok) return null;

      const data = await response.json() as any;
      return this.parseManifest(data, manifestUrl);
    } catch (err) {
      console.warn('[pwa] failed to fetch manifest:', err);
      return null;
    }
  }

  /**
   * Install a PWA.
   */
  async install(manifest: PwaManifest, origin: string): Promise<InstalledPwa> {
    const id = this.generateId(origin, manifest.startUrl);

    // Download and cache the best icon
    const iconPath = await this.downloadBestIcon(manifest.icons, origin);

    // Try to register protocol handler
    let protocolHandler: string | null = null;
    try {
      protocolHandler = `pwa-${id}`;
      // Note: app.setAsDefaultProtocolClient requires a protocol scheme
      // We store it but actual OS registration depends on platform
    } catch { /* ignore */ }

    const installed: InstalledPwa = {
      id,
      name: manifest.name,
      shortName: manifest.shortName || manifest.name,
      description: manifest.description || '',
      startUrl: new URL(manifest.startUrl, origin).href,
      scope: manifest.scope ? new URL(manifest.scope, origin).href : origin,
      display: manifest.display,
      themeColor: manifest.themeColor || '#000000',
      backgroundColor: manifest.backgroundColor || '#ffffff',
      iconPath,
      installOrigin: origin,
      installedAt: Date.now(),
      lastLaunchAt: 0,
      launchCount: 0,
      profileId: this.profileId,
      protocolHandler,
      osRegistered: false,
      shortcuts: manifest.shortcuts || [],
    };

    // Save to database
    this.saveToDb(installed);

    // Try OS registration
    try {
      await this.registerWithOs(installed);
    } catch (err) {
      console.warn('[pwa] OS registration failed (non-fatal):', err);
    }

    console.log(`[pwa] installed: ${installed.name} (${installed.id})`);
    return installed;
  }

  /**
   * Uninstall a PWA.
   */
  async uninstall(pwaId: string): Promise<boolean> {
    const pwa = this.getFromDb(pwaId);
    if (!pwa) return false;

    // Remove icon
    if (pwa.iconPath && fs.existsSync(pwa.iconPath)) {
      try { fs.unlinkSync(pwa.iconPath); } catch { /* ignore */ }
    }

    // Unregister from OS
    try {
      await this.unregisterFromOs(pwa);
    } catch { /* ignore */ }

    // Remove from database
    this.removeFromDb(pwaId);

    console.log(`[pwa] uninstalled: ${pwa.name} (${pwaId})`);
    return true;
  }

  /**
   * Launch a PWA in an isolated window.
   */
  async launch(pwaId: string): Promise<BrowserWindow | null> {
    const pwa = this.getFromDb(pwaId);
    if (!pwa) return null;

    // Create isolated PWA window
    const win = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 400,
      minHeight: 300,
      frame: pwa.display !== 'fullscreen',
      autoHideMenuBar: true,
      backgroundColor: pwa.backgroundColor || '#ffffff',
      icon: pwa.iconPath || undefined,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        session: session.defaultSession,
      },
    });

    // Set PWA-specific flags
    (win as any).isPwa = true;
    (win as any).pwaId = pwaId;
    (win as any).pwaOrigin = pwa.installOrigin;

    // Load the PWA
    await win.loadURL(pwa.startUrl);

    // Update launch stats
    this.updateLaunchStats(pwaId);

    // Handle window close
    win.on('closed', () => {
      // PWA window closed — background continues if supported
    });

    console.log(`[pwa] launched: ${pwa.name}`);
    return win;
  }

  /**
   * Get all installed PWAs.
   */
  getAll(): InstalledPwa[] {
    return this.getAllFromDb();
  }

  /**
   * Get a specific installed PWA.
   */
  get(pwaId: string): InstalledPwa | null {
    return this.getFromDb(pwaId);
  }

  /**
   * Check if a URL is within a PWA's scope.
   */
  findPwaForUrl(url: string): InstalledPwa | null {
    const pwas = this.getAllFromDb();
    for (const pwa of pwas) {
      if (url.startsWith(pwa.scope)) return pwa;
    }
    return null;
  }

  // --- Private ---

  private async discoverManifestUrl(pageUrl: string): Promise<string | null> {
    try {
      const response = await fetch(pageUrl, {
        signal: AbortSignal.timeout(10000),
        headers: { 'Accept': 'text/html' },
      });
      const html = await response.text();

      // Look for <link rel="manifest" href="...">
      const match = html.match(/<link[^>]*rel=["']manifest["'][^>]*href=["']([^"']+)["']/i);
      if (match) return new URL(match[1], pageUrl).href;

      // Look for manifest.json at common locations
      const origin = new URL(pageUrl).origin;
      const commonPaths = ['/manifest.json', '/manifest.webmanifest', '/site.webmanifest'];
      for (const p of commonPaths) {
        try {
          const resp = await fetch(origin + p, { method: 'HEAD', signal: AbortSignal.timeout(3000) });
          if (resp.ok) return origin + p;
        } catch { /* continue */ }
      }
    } catch { /* ignore */ }
    return null;
  }

  private parseManifest(data: any, manifestUrl: string): PwaManifest {
    const baseUrl = new URL('.', manifestUrl).href;
    return {
      name: data.name || data.short_name || 'Untitled App',
      shortName: data.short_name || data.name || 'App',
      description: data.description || '',
      startUrl: data.start_url || '/',
      display: data.display || 'standalone',
      orientation: data.orientation || 'any',
      themeColor: data.theme_color || '#000000',
      backgroundColor: data.background_color || '#ffffff',
      icons: (data.icons || []).map((i: any) => ({
        src: new URL(i.src, baseUrl).href,
        sizes: i.sizes || 'any',
        type: i.type || 'image/png',
        purpose: i.purpose || 'any',
      })),
      shortcuts: (data.shortcuts || []).map((s: any) => ({
        name: s.name || '',
        shortName: s.short_name || s.name || '',
        url: s.url || '/',
        icons: (s.icons || []).map((i: any) => ({
          src: new URL(i.src, baseUrl).href,
          sizes: i.sizes || 'any',
          type: i.type || 'image/png',
          purpose: i.purpose || 'any',
        })),
      })),
      categories: data.categories || [],
      lang: data.lang || 'en',
      dir: data.dir || 'ltr',
      scope: data.scope || '/',
      relatedApplications: data.related_applications || [],
      preferRelatedApplications: data.prefer_related_applications || false,
    };
  }

  private async downloadBestIcon(icons: PwaIcon[], origin: string): Promise<string> {
    if (!icons.length) return '';

    // Prefer 512x512, then 192x192, then any
    const sorted = icons
      .filter(i => i.purpose !== 'maskable')
      .sort((a, b) => {
        const sizeA = parseInt(a.sizes) || 0;
        const sizeB = parseInt(b.sizes) || 0;
        // Prefer 512
        if (sizeA === 512) return -1;
        if (sizeB === 512) return 1;
        // Then 192
        if (sizeA === 192) return -1;
        if (sizeB === 192) return 1;
        return sizeB - sizeA;
      });

    const icon = sorted[0];
    if (!icon) return '';

    try {
      const response = await fetch(icon.src, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) return '';

      const buffer = Buffer.from(await response.arrayBuffer());
      const filename = `${this.generateId(origin, '')}.png`;
      const filepath = path.join(this.iconCacheDir, filename);
      fs.writeFileSync(filepath, buffer);
      return filepath;
    } catch {
      return '';
    }
  }

  private async registerWithOs(pwa: InstalledPwa): Promise<void> {
    // On Windows, we can create a shortcut
    // On macOS/Linux, protocol handler registration is the main mechanism
    // This is best-effort and platform-dependent

    if (process.platform === 'win32') {
      try {
        const desktop = app.getPath('desktop');
        const shortcutPath = path.join(desktop, `${pwa.name.replace(/[<>:"/\\|?*]/g, '_')}.lnk`);
        const success = shell.writeShortcutLink(shortcutPath, {
          target: process.execPath,
          args: `--pwa=true --pwa-url="${pwa.startUrl}"`,
          description: `Launch ${pwa.name}`,
          icon: pwa.iconPath ? pwa.iconPath : process.execPath,
          iconIndex: 0
        });
        if (success) {
          console.log(`[pwa] OS registration: Created Windows shortcut at ${shortcutPath}`);
        } else {
          console.warn(`[pwa] OS registration: Failed to create Windows shortcut at ${shortcutPath}`);
        }
      } catch (err) {
        console.error(`[pwa] OS registration error:`, err);
      }
    } else if (process.platform === 'darwin') {
      // macOS: limited PWA support
      console.log(`[pwa] OS registration: ${pwa.name} (macOS has limited PWA support)`);
    } else {
      // Linux: .desktop file
      console.log(`[pwa] OS registration: ${pwa.name} (Linux .desktop file not implemented)`);
    }
  }

  private async unregisterFromOs(pwa: InstalledPwa): Promise<void> {
    if (process.platform === 'win32') {
      try {
        const desktop = app.getPath('desktop');
        const shortcutPath = path.join(desktop, `${pwa.name.replace(/[<>:"/\\|?*]/g, '_')}.lnk`);
        if (fs.existsSync(shortcutPath)) {
          fs.unlinkSync(shortcutPath);
          console.log(`[pwa] OS unregistration: Removed Windows shortcut at ${shortcutPath}`);
        }
      } catch (err) {
        console.error(`[pwa] OS unregistration error:`, err);
      }
    }
    console.log(`[pwa] OS unregistration: ${pwa.name}`);
  }

  private generateId(origin: string, startUrl: string): string {
    const input = `${origin}${startUrl}`;
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      hash = ((hash << 5) - hash) + input.charCodeAt(i);
      hash = hash & hash;
    }
    return `pwa_${Math.abs(hash).toString(36)}`;
  }

  private ensureIconCacheDir(): void {
    if (!fs.existsSync(this.iconCacheDir)) {
      fs.mkdirSync(this.iconCacheDir, { recursive: true });
    }
  }

  // --- Database ---

  private initializeDb(): void {
    try {
      getDb().exec(`
        CREATE TABLE IF NOT EXISTS installed_pwas (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          short_name TEXT NOT NULL,
          description TEXT DEFAULT '',
          start_url TEXT NOT NULL,
          scope TEXT DEFAULT '/',
          display TEXT DEFAULT 'standalone',
          theme_color TEXT DEFAULT '#000000',
          background_color TEXT DEFAULT '#ffffff',
          icon_path TEXT DEFAULT '',
          install_origin TEXT NOT NULL,
          installed_at INTEGER NOT NULL,
          last_launch_at INTEGER DEFAULT 0,
          launch_count INTEGER DEFAULT 0,
          profile_id TEXT DEFAULT 'default',
          protocol_handler TEXT,
          os_registered BOOLEAN DEFAULT 0,
          shortcuts_json TEXT DEFAULT '[]'
        );
      `);
    } catch { /* table may already exist */ }
  }

  private saveToDb(pwa: InstalledPwa): void {
    try {
      getDb().prepare(`
        INSERT OR REPLACE INTO installed_pwas
        (id, name, short_name, description, start_url, scope, display, theme_color, background_color,
         icon_path, install_origin, installed_at, last_launch_at, launch_count, profile_id,
         protocol_handler, os_registered, shortcuts_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        pwa.id, pwa.name, pwa.shortName, pwa.description, pwa.startUrl, pwa.scope,
        pwa.display, pwa.themeColor, pwa.backgroundColor, pwa.iconPath,
        pwa.installOrigin, pwa.installedAt, pwa.lastLaunchAt, pwa.launchCount,
        pwa.profileId, pwa.protocolHandler, pwa.osRegistered ? 1 : 0,
        JSON.stringify(pwa.shortcuts),
      );
    } catch (err) {
      console.error('[pwa] failed to save to DB:', err);
    }
  }

  private getFromDb(id: string): InstalledPwa | null {
    try {
      const row = getDb().prepare('SELECT * FROM installed_pwas WHERE id = ? AND profile_id = ?')
        .get(id, this.profileId) as any;
      return row ? this.rowToPwa(row) : null;
    } catch { return null; }
  }

  private getAllFromDb(): InstalledPwa[] {
    try {
      const rows = getDb().prepare('SELECT * FROM installed_pwas WHERE profile_id = ? ORDER BY last_launch_at DESC')
        .all(this.profileId) as any[];
      return rows.map(r => this.rowToPwa(r));
    } catch { return []; }
  }

  private removeFromDb(id: string): void {
    try {
      getDb().prepare('DELETE FROM installed_pwas WHERE id = ? AND profile_id = ?').run(id, this.profileId);
    } catch { /* ignore */ }
  }

  private updateLaunchStats(id: string): void {
    try {
      getDb().prepare(`
        UPDATE installed_pwas SET last_launch_at = ?, launch_count = launch_count + 1
        WHERE id = ? AND profile_id = ?
      `).run(Date.now(), id, this.profileId);
    } catch { /* ignore */ }
  }

  private rowToPwa(row: any): InstalledPwa {
    return {
      id: row.id,
      name: row.name,
      shortName: row.short_name,
      description: row.description || '',
      startUrl: row.start_url,
      scope: row.scope || '/',
      display: row.display || 'standalone',
      themeColor: row.theme_color || '#000000',
      backgroundColor: row.background_color || '#ffffff',
      iconPath: row.icon_path || '',
      installOrigin: row.install_origin,
      installedAt: row.installed_at,
      lastLaunchAt: row.last_launch_at || 0,
      launchCount: row.launch_count || 0,
      profileId: row.profile_id || 'default',
      protocolHandler: row.protocol_handler || null,
      osRegistered: Boolean(row.os_registered),
      shortcuts: JSON.parse(row.shortcuts_json || '[]'),
    };
  }
}

// --- Singleton ---

const managers = new Map<string, PwaManager>();

export function getPwaManager(profileId: string = 'default'): PwaManager {
  let manager = managers.get(profileId);
  if (!manager) {
    manager = new PwaManager(profileId);
    managers.set(profileId, manager);
  }
  return manager;
}
