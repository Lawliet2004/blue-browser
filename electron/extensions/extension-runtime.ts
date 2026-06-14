/**
 * Extension Runtime Manager
 *
 * Orchestrates extension lifecycle, background pages, content scripts,
 * event dispatching, and messaging. Survives popup closure.
 *
 * Architecture:
 *   - ExtensionRuntime: per-profile runtime that manages all extensions
 *   - BackgroundManager: keeps background pages alive, dispatches events
 *   - ContentScriptManager: injects content scripts on navigation
 *   - MessageRouter: routes messages between popup ↔ background ↔ content
 *   - ExtensionStorage: per-extension key-value storage
 */

import { session, BrowserWindow, type WebContents } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { getDb } from '../db/database';

// --- Types ---

export interface ExtensionContext {
  id: string;
  name: string;
  version: string;
  manifestVersion: number;
  enabled: boolean;
  loaded: boolean;
  backgroundRunning: boolean;
  permissions: string[];
  contentScripts: ContentScriptDef[];
  warnings: string[];
  unsupportedApis: string[];
  storageUsedBytes: number;
  lastError: string | null;
  lastErrorTime: number;
  popupWebContentsIds: number[];
}

export interface ContentScriptDef {
  matches: string[];
  js: string[];
  css: string[];
  runAt: 'document_start' | 'document_end' | 'document_idle';
  allFrames: boolean;
}

export interface ExtensionEvent {
  type: string;
  data: any;
  timestamp: number;
}

export interface ExtensionError {
  message: string;
  timestamp: number;
  source: string;
}

export interface ExtensionDiagnostics {
  totalExtensions: number;
  enabledExtensions: number;
  runningBackgrounds: number;
  totalErrors: number;
  extensions: ExtensionContext[];
}

// MV3 APIs we can partially or fully support
const SUPPORTED_APIS = [
  'tabs', 'storage', 'runtime', 'webNavigation', 'webRequest',
  'contextMenus', 'browserAction', 'action', 'permissions', 'alarms',
  'notifications', 'cookies', 'history', 'bookmarks', 'downloads',
  'sessions', 'commands', 'management',
];

// MV3 APIs we cannot support in Electron
const UNSUPPORTED_APIS = [
  'nativeMessaging', 'declarativeNetRequest', 'sidePanel', 'offscreen',
  'scripting', 'topSites', 'fontSettings', 'pageCapture', 'tabCapture',
  'desktopCapture', 'printing', 'gcm', 'identity', 'instanceID',
];

// --- Extension Runtime (per-profile) ---

export class ExtensionRuntime {
  private profileId: string;
  private extensions = new Map<string, ExtensionContext>();
  private runningBackgrounds = new Map<string, { webContentsId: number; persistent: boolean }>();
  private eventQueue: ExtensionEvent[] = [];
  private errorLog: ExtensionError[] = [];
  private injectedTabs = new Map<string, Set<string>>(); // tabKey → Set<injectKey>
  private maxQueueSize = 1000;
  private maxErrorLog = 200;

  constructor(profileId: string) {
    this.profileId = profileId;
  }

  /**
   * Initialize runtime: load all enabled extensions from DB.
   */
  async initialize(): Promise<void> {
    try {
      const { getAllExtensionsFromDb } = require('../db/extensions');
      const dbExts = getAllExtensionsFromDb(this.profileId);
      for (const dbExt of dbExts) {
        if (dbExt.enabled !== false && dbExt.path) {
          try {
            const ext = await session.defaultSession.loadExtension(dbExt.path, { allowFileAccess: true });
            this.registerExtension(ext.id, ext.name, ext.manifest.version || '0.0', ext.manifest, dbExt.path);
          } catch (err) {
            this.logError(`Failed to load extension ${dbExt.name}: ${err}`, 'init');
          }
        }
      }
      console.log(`[extensions] runtime initialized for profile ${this.profileId}: ${this.extensions.size} extensions`);
    } catch (err) {
      this.logError(`Runtime initialization failed: ${err}`, 'init');
    }
  }

  /**
   * Load a new extension from a directory path.
   */
  async loadExtension(extPath: string, existingId?: string): Promise<ExtensionContext | null> {
    try {
      const ext = await session.defaultSession.loadExtension(extPath, { allowFileAccess: true });
      const ctx = this.registerExtension(ext.id, ext.name, ext.manifest.version || '0.0', ext.manifest, extPath);

      // Persist to DB
      const { addExtensionEntry } = require('../db/extensions');
      addExtensionEntry(this.profileId, {
        id: ext.id, path: extPath, name: ext.name,
        version: ext.manifest.version || '0.0',
        manifestVersion: ext.manifest.manifest_version || 2,
        permissions: ext.manifest.permissions || [],
      });

      return ctx;
    } catch (err) {
      this.logError(`Failed to load extension from ${extPath}: ${err}`, 'load');
      return null;
    }
  }

  /**
   * Register an extension in the runtime.
   */
  private registerExtension(
    id: string, name: string, version: string, manifest: any, extPath: string,
  ): ExtensionContext {
    const contentScripts: ContentScriptDef[] = [];
    if (manifest.content_scripts) {
      for (const cs of manifest.content_scripts) {
        contentScripts.push({
          matches: cs.matches || ['<all_urls>'],
          js: cs.js || [],
          css: cs.css || [],
          runAt: cs.run_at || 'document_idle',
          allFrames: cs.all_frames || false,
        });
      }
    }

    const { supported, unsupported, warnings } = checkApiCompatibility(manifest);

    const ctx: ExtensionContext = {
      id, name, version,
      manifestVersion: manifest.manifest_version || 2,
      enabled: true, loaded: true, backgroundRunning: false,
      permissions: manifest.permissions || [],
      contentScripts, warnings, unsupportedApis: unsupported,
      storageUsedBytes: this.getStorageSize(id),
      lastError: null, lastErrorTime: 0,
      popupWebContentsIds: [],
    };

    this.extensions.set(id, ctx);
    return ctx;
  }

  /**
   * Set extension enabled/disabled.
   */
  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const ext = this.extensions.get(id);
    if (!ext) return;

    const { setExtensionEnabledInDb } = require('../db/extensions');
    setExtensionEnabledInDb(this.profileId, id, enabled);

    if (enabled) {
      ext.enabled = true;
      const dbExts = require('../db/extensions').getAllExtensionsFromDb(this.profileId);
      const dbExt = dbExts.find((e: any) => e.id === id);
      if (dbExt?.path) {
        try {
          await session.defaultSession.loadExtension(dbExt.path, { allowFileAccess: true });
          ext.loaded = true;
        } catch (err) {
          this.logError(`Failed to reload extension ${ext.name}: ${err}`, 'enable');
        }
      }
    } else {
      ext.enabled = false;
      ext.loaded = false;
      this.stopBackground(id);
      session.defaultSession.removeExtension(id);
    }
  }

  /**
   * Remove an extension completely.
   */
  remove(id: string): void {
    this.stopBackground(id);
    this.extensions.delete(id);
    session.defaultSession.removeExtension(id);
    const { removeExtensionEntry } = require('../db/extensions');
    removeExtensionEntry(this.profileId, id);
    // Clear storage
    try {
      getDb().prepare('DELETE FROM extension_storage WHERE extension_id = ?').run(id);
    } catch { /* ignore */ }
  }

  /**
   * Start background for an extension.
   */
  async startBackground(extensionId: string): Promise<boolean> {
    const ext = this.extensions.get(extensionId);
    if (!ext) return false;

    const exts = session.defaultSession.getAllExtensions();
    const activeExt = exts.find(e => e.id === extensionId);
    if (!activeExt) return false;

    try {
      const manifest = activeExt.manifest;
      if (!manifest?.background) return false;

      const bgPage = new BrowserWindow({
        show: false, width: 1, height: 1,
        webPreferences: {
          contextIsolation: true, nodeIntegration: false,
          sandbox: false, session: session.defaultSession,
        },
      });

      if (manifest.background.scripts) {
        // MV2 background page
        const scripts = manifest.background.scripts as string[];
        const scriptTags = scripts.map((s: string) => `<script src="${s}"></script>`).join('\n');
        const html = `<!DOCTYPE html><html><head></head><body>${scriptTags}</body></html>`;
        const htmlPath = path.join(activeExt.path, '__bg.html');
        fs.writeFileSync(htmlPath, html, 'utf-8');
        await bgPage.loadFile(htmlPath);
        try { fs.unlinkSync(htmlPath); } catch { /* ignore */ }
      } else if (manifest.background.service_worker) {
        // MV3 service worker — best-effort event page fallback
        const swScript = manifest.background.service_worker;
        const html = `<!DOCTYPE html><html><head>
<script>navigator.serviceWorker.register('${swScript}').catch(e => console.warn('SW register failed:', e));</script>
</head><body></body></html>`;
        const htmlPath = path.join(activeExt.path, '__sw_bg.html');
        fs.writeFileSync(htmlPath, html, 'utf-8');
        await bgPage.loadFile(htmlPath);
        try { fs.unlinkSync(htmlPath); } catch { /* ignore */ }
      }

      this.runningBackgrounds.set(extensionId, {
        webContentsId: bgPage.webContents.id,
        persistent: manifest.background.persistent !== false,
      });
      ext.backgroundRunning = true;
      console.log(`[extensions] background started for ${ext.name} (${extensionId})`);
      return true;
    } catch (err) {
      this.logError(`Failed to start background for ${ext.name}: ${err}`, 'background');
      return false;
    }
  }

  /**
   * Stop background for an extension.
   */
  stopBackground(extensionId: string): void {
    const bg = this.runningBackgrounds.get(extensionId);
    if (bg) {
      try {
        const wc = require('electron').webContents.fromId(bg.webContentsId);
        if (wc && !wc.isDestroyed()) {
          const win = BrowserWindow.fromWebContents(wc);
          if (win && !win.isDestroyed()) win.close();
        }
      } catch { /* already destroyed */ }
      this.runningBackgrounds.delete(extensionId);
      const ext = this.extensions.get(extensionId);
      if (ext) ext.backgroundRunning = false;
    }
  }

  /**
   * Register a popup webContents for an extension.
   */
  registerPopup(extensionId: string, webContentsId: number): void {
    const ext = this.extensions.get(extensionId);
    if (ext && !ext.popupWebContentsIds.includes(webContentsId)) {
      ext.popupWebContentsIds.push(webContentsId);
    }
  }

  /**
   * Unregister a popup webContents.
   */
  unregisterPopup(extensionId: string, webContentsId: number): void {
    const ext = this.extensions.get(extensionId);
    if (ext) {
      ext.popupWebContentsIds = ext.popupWebContentsIds.filter(id => id !== webContentsId);
    }
  }

  /**
   * Dispatch a browser event to all running extension backgrounds.
   */
  dispatchEvent(type: string, data: any): void {
    const event: ExtensionEvent = { type, data, timestamp: Date.now() };
    this.eventQueue.push(event);
    if (this.eventQueue.length > this.maxQueueSize) this.eventQueue.shift();

    for (const [extId, bg] of this.runningBackgrounds) {
      try {
        const wc = require('electron').webContents.fromId(bg.webContentsId);
        if (wc && !wc.isDestroyed()) {
          const safeData = JSON.stringify(data).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          wc.executeJavaScript(`
            if (typeof chrome !== 'undefined' && chrome.runtime) {
              try {
                const listeners = chrome.runtime._eventListeners?.['${type}'] || [];
                listeners.forEach(fn => fn(JSON.parse('${safeData}')));
              } catch(e) { console.warn('Event dispatch error:', e); }
            }
          `).catch(() => {});
        }
      } catch { /* extension removed */ }
    }
  }

  /**
   * Inject content scripts for a webContents if needed.
   */
  async injectContentScripts(webContents: WebContents, url: string): Promise<void> {
    if (!url || url.startsWith('chrome://') || url.startsWith('devtools://') || url.startsWith('about:')) return;

    const tabKey = `${webContents.id}`;
    for (const [extId, ext] of this.extensions) {
      if (!ext.enabled || !ext.loaded) continue;
      for (const script of ext.contentScripts) {
        if (this.matchesUrl(url, script.matches)) {
          const injectKey = `${extId}:${script.js.join(',')}`;
          if (this.injectedTabs.get(tabKey)?.has(injectKey)) continue;

          try {
            for (const css of script.css) {
              const cssPath = path.join(this.getExtensionPath(extId), css);
              if (fs.existsSync(cssPath)) {
                await webContents.insertCSS(fs.readFileSync(cssPath, 'utf-8'), { cssOrigin: 'user' });
              }
            }
            for (const js of script.js) {
              const jsPath = path.join(this.getExtensionPath(extId), js);
              if (fs.existsSync(jsPath)) {
                await webContents.executeJavaScript(fs.readFileSync(jsPath, 'utf-8'));
              }
            }
            if (!this.injectedTabs.has(tabKey)) this.injectedTabs.set(tabKey, new Set());
            this.injectedTabs.get(tabKey)!.add(injectKey);
          } catch (err) {
            this.logError(`Content script injection failed for ${ext.name}: ${err}`, 'content-script');
          }
        }
      }
    }
  }

  /**
   * Clear injection tracking for a tab.
   */
  clearTabInjection(webContentsId: number): void {
    this.injectedTabs.delete(`${webContentsId}`);
  }

  // --- Storage ---

  setStorage(extensionId: string, key: string, value: any): void {
    try {
      getDb().prepare(
        "INSERT INTO extension_storage (extension_id, key, value) VALUES (?, ?, ?) ON CONFLICT(extension_id, key) DO UPDATE SET value = excluded.value"
      ).run(extensionId, key, JSON.stringify(value));
    } catch (err) {
      this.logError(`Storage set failed: ${err}`, 'storage');
    }
  }

  getStorage(extensionId: string, key: string): any {
    try {
      const row = getDb().prepare("SELECT value FROM extension_storage WHERE extension_id = ? AND key = ?").get(extensionId, key) as { value: string } | undefined;
      return row ? JSON.parse(row.value) : undefined;
    } catch { return undefined; }
  }

  removeStorage(extensionId: string, key: string): void {
    try {
      getDb().prepare("DELETE FROM extension_storage WHERE extension_id = ? AND key = ?").run(extensionId, key);
    } catch { /* ignore */ }
  }

  private getStorageSize(extensionId: string): number {
    try {
      const row = getDb().prepare("SELECT COALESCE(SUM(LENGTH(value)), 0) as total FROM extension_storage WHERE extension_id = ?").get(extensionId) as { total: number };
      return row.total;
    } catch { return 0; }
  }

  // --- Diagnostics ---

  getDiagnostics(): ExtensionDiagnostics {
    const exts = Array.from(this.extensions.values()).map(ext => ({
      ...ext,
      storageUsedBytes: this.getStorageSize(ext.id),
    }));
    return {
      totalExtensions: exts.length,
      enabledExtensions: exts.filter(e => e.enabled).length,
      runningBackgrounds: this.runningBackgrounds.size,
      totalErrors: this.errorLog.length,
      extensions: exts,
    };
  }

  getExtensionErrors(extensionId: string): ExtensionError[] {
    return this.errorLog.filter(e => e.source === extensionId || e.source === 'init' || e.source === 'load');
  }

  getRecentEvents(limit = 50): ExtensionEvent[] {
    return this.eventQueue.slice(-limit);
  }

  // --- Helpers ---

  private logError(message: string, source: string): void {
    const err: ExtensionError = { message, timestamp: Date.now(), source };
    this.errorLog.push(err);
    if (this.errorLog.length > this.maxErrorLog) this.errorLog.shift();
    console.error(`[extensions:${this.profileId}] ${message}`);
  }

  private matchesUrl(url: string, patterns: string[]): boolean {
    try {
      const parsed = new URL(url);
      for (const pattern of patterns) {
        if (this.matchPattern(parsed, pattern)) return true;
      }
    } catch { /* invalid URL */ }
    return false;
  }

  private matchPattern(url: URL, pattern: string): boolean {
    if (pattern === '<all_urls>') return true;
    const m = pattern.match(/^(\*|https?|file):\/\/([^/]+)(\/.*)?$/);
    if (!m) return false;
    const [, scheme, host, urlPath] = m;
    if (scheme !== '*' && scheme !== url.protocol.replace(':', '')) return false;
    if (host === '*') { /* any host */ }
    else if (host.startsWith('*.')) {
      const domain = host.slice(2);
      if (url.hostname !== domain && !url.hostname.endsWith('.' + domain)) return false;
    } else {
      if (url.hostname !== host) return false;
    }
    if (urlPath && urlPath !== '/*') {
      if (!url.pathname.startsWith(urlPath.replace(/\*/g, ''))) return false;
    }
    return true;
  }

  private getExtensionPath(extensionId: string): string {
    try {
      const ext = session.defaultSession.getAllExtensions().find(e => e.id === extensionId);
      return ext ? ext.path : '';
    } catch { return ''; }
  }
}

// --- API Compatibility Checker ---

export function checkApiCompatibility(manifest: any): { supported: string[]; unsupported: string[]; warnings: string[] } {
  const supported: string[] = [];
  const unsupported: string[] = [];
  const warnings: string[] = [];
  const permissions: any[] = manifest.permissions || [];

  for (const perm of permissions) {
    const permName = typeof perm === 'string' ? perm : perm?.id || '';
    if (SUPPORTED_APIS.some(api => permName.startsWith(api))) supported.push(permName);
    else if (UNSUPPORTED_APIS.some(api => permName.startsWith(api))) unsupported.push(permName);
  }

  if (manifest.manifest_version === 3) {
    if (manifest.background?.service_worker) warnings.push('Service worker background: limited Electron support — using event page fallback');
    if (manifest.declarative_net_request) warnings.push('declarativeNetRequest: not supported — use webRequest API instead');
    if (manifest.side_panel) warnings.push('sidePanel API: not supported in Electron');
    if (manifest.offscreen) warnings.push('offscreen API: not supported in Electron');
  }

  if (manifest.content_security_policy) {
    const csp = typeof manifest.content_security_policy === 'string'
      ? manifest.content_security_policy
      : manifest.content_security_policy?.extension_pages;
    if (csp && (csp.includes('unsafe-eval') || csp.includes('unsafe-inline'))) {
      warnings.push('Extension uses relaxed CSP — may have limited functionality in sandboxed mode');
    }
  }

  return { supported, unsupported, warnings };
}

// --- Per-profile runtime instances ---

const runtimes = new Map<string, ExtensionRuntime>();

export function getExtensionRuntime(profileId: string = 'default'): ExtensionRuntime {
  let runtime = runtimes.get(profileId);
  if (!runtime) {
    runtime = new ExtensionRuntime(profileId);
    runtimes.set(profileId, runtime);
  }
  return runtime;
}
