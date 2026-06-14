import * as Electron from 'electron';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { initDatabase, closeDatabase, seedProfileData } from './db/database';
import { BrowserViewManager } from './browser-view-manager';
import { TerminalManager } from './terminal-manager';
import { registerIpcHandlers, unregisterIpcHandlers, startMemoryPolling, stopMemoryPolling } from './ipc-handlers';
import { SyncScheduler } from './sync/sync-scheduler';
import { applySessionSecurity, setOnBlockedRequestCallback, setGetOriginForWebContents } from './security/session-policy';
import { getAppKey } from './security/app-key';
import { blockReasonForBrowserViewNav } from './security/url-policy';
import { setupPrivacyEngine } from './security/privacy-engine';
import { setupTranslationService } from './utils/translation-service';
import { getAllExtensionsFromDb } from './db/extensions';
import { registerUpdater, unregisterUpdater } from './updater';
import { IPC } from '../shared/ipc-types';
import { logInfo, logError } from './utils/logger';

// Services
import { hardwareChooserService } from './services/hardware-chooser-service';
import { syncWebsocketService } from './services/sync-websocket-service';
import { getAdblockEngine } from './adblock';
import { getExtensionRuntime } from './extensions';

const { app, BrowserWindow, nativeTheme, shell, session } = Electron;

// Debug Electron import
console.log('[main] Electron module debug:', {
  hasApp: !!app,
  appType: typeof app,
  hasBrowserWindow: !!BrowserWindow,
  browserWindowType: typeof BrowserWindow,
  processVersionsElectron: process.versions.electron,
});

// Ensure we're running in Electron main process
if (typeof process !== 'undefined' && !process.versions.electron) {
  console.error('[main] This file must be run in Electron main process, not regular Node.js');
  process.exit(1);
}

// Ensure app is available
if (!app) {
  console.error('[main] Electron app is not available after import');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Global error handlers — installed FIRST so any later throw is contained.
// ---------------------------------------------------------------------------

process.on('uncaughtException', (err) => {
  console.error('[main] uncaughtException:', err);
  logError('uncaughtException', err instanceof Error ? err.stack : String(err));
});
process.on('unhandledRejection', (reason) => {
  console.error('[main] unhandledRejection:', reason);
  logError('unhandledRejection', reason instanceof Error ? reason.stack : String(reason));
});

// ---------------------------------------------------------------------------
// Pre-app hardening
// ---------------------------------------------------------------------------

if (app.isPackaged) {
  app.commandLine.removeSwitch('remote-debugging-port');
  app.commandLine.removeSwitch('inspect');
  app.commandLine.removeSwitch('inspect-brk');
}

// ---------------------------------------------------------------------------
// Memory-efficiency flags (must be set BEFORE app.whenReady)
// ---------------------------------------------------------------------------

app.commandLine.appendSwitch('process-per-site');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
app.commandLine.appendSwitch('disk-cache-size', '209715200');   // 200 MB (was 500 MB)
app.commandLine.appendSwitch('media-cache-size', '52428800');   // 50 MB (was 100 MB)

// Isolate GPU and disk caches from the real Chrome browser.
// Without this, both Chromium-based apps fight over the same GPU shader
// cache directory, causing "Access is denied" errors (cache_util_win.cc)
// and eventually destabilising Chrome's GPU process, leading to crashes.
const userDataPath = app.getPath('userData');
app.commandLine.appendSwitch('disk-cache-dir', path.join(userDataPath, 'Cache'));
app.commandLine.appendSwitch('gpu-disk-cache-dir', path.join(userDataPath, 'GPUCache'));

const disabledFeatures = [
  'CalculateNativeWinOcclusion',
];
if (app.isPackaged) disabledFeatures.push('OutOfBlinkCors');
app.commandLine.appendSwitch('disable-features', disabledFeatures.join(','));

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  console.error('[main] Another instance is already running. Exiting.');
  app.quit();
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Early Settings Init (must happen before app.whenReady)
// ---------------------------------------------------------------------------
try {
  initDatabase();
  setupPrivacyEngine(app);
  const { getAllSettings } = require('./db/settings');
  const settings = getAllSettings('default');
  
  if (settings?.hardwareAccelerationEnabled === false || settings?.experimentalFlags?.['hardware-acceleration'] === false) {
    app.disableHardwareAcceleration();
    app.commandLine.appendSwitch('disable-gpu');
    app.commandLine.appendSwitch('disable-gpu-compositing');
  }

  if (settings?.experimentalFlags?.['process-per-site']) {
    app.commandLine.appendSwitch('process-per-site');
  }

  if (settings?.experimentalFlags?.['v8-heap-cap']) {
    app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256 --max-semi-space-size=16');
  } else {
    // Default cap — keep in sync with the earlier --max-old-space-size
    app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
  }

  // Set global for background apps check
  (global as any).backgroundAppsEnabled = settings?.backgroundAppsEnabled ?? false;
} catch (err) {
  console.warn('Failed to apply early settings:', err);
}

const windows = new Map<string, Electron.BrowserWindow>();
let manager: BrowserViewManager | null = null;
let terminals: TerminalManager | null = null;
let syncScheduler: SyncScheduler | null = null;

function isDev(): boolean {
  return process.env.NODE_ENV === 'development' || !app.isPackaged;
}

export function createWindow(windowId: string = randomUUID(), incognito = false, pwaUrl?: string, profileId = 'default'): Electron.BrowserWindow {
  if (!incognito) {
    seedProfileData(profileId);
  }

  // Read theme setting early to pass to preload for FOUC prevention
  let themeMode = 'system';
  try {
    const { getAllSettings } = require('./db/settings');
    const settings = getAllSettings(profileId);
    themeMode = settings?.theme || 'system';
  } catch { /* use default */ }

  let sessionString: string | undefined;
  if (incognito) {
    sessionString = `incognito-${windowId}`;
  } else if (profileId !== 'default') {
    sessionString = `persist:profile-${profileId}`;
  }

  const targetSession = sessionString ? session.fromPartition(sessionString) : session.defaultSession;
  
  // Apply security policies to the new incognito or profile partition
  if (incognito || profileId !== 'default') {
      applySessionSecurity(profileId, targetSession);
  }

  const isPwa = !!pwaUrl;

  const win = new BrowserWindow({
    width: isPwa ? 1024 : 1280,
    height: isPwa ? 768 : 800,
    x: 100,
    y: 100,
    minWidth: isPwa ? 400 : 720,
    minHeight: isPwa ? 300 : 480,
    frame: true,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#202124' : '#ffffff',
    show: true,
    webPreferences: {
      session: targetSession,
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      sandbox: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      webviewTag: false,
      plugins: true,
      spellcheck: true,
      // Pass windowId and profileId to the renderer via additionalArguments
      additionalArguments: [
        `--window-id=${windowId}`,
        `--profile-id=${profileId}`,
        `--incognito=${incognito}`,
        `--theme=${themeMode}`,
        ...(isPwa ? [`--pwa=true`, `--pwa-url=${pwaUrl}`] : [])
      ],
    },
  });

  (win as any).windowId = windowId;
  (win as any).profileId = profileId;
  (win as any).isIncognito = incognito;
  (win as any).isPwa = isPwa;
  (win as any).pwaUrl = pwaUrl;
  windows.set(windowId, win);

  // Window shows immediately — ready-to-show not reliable under --use-gl=swiftshader
  win.center();
  win.focus();

  win.on('closed', () => {
    windows.delete(windowId);
    manager?.closeTabsForWindow(windowId);
    if (incognito) {
      const partitionSession = session.fromPartition(`incognito-${windowId}`);
      partitionSession.clearStorageData({
        storages: ['cookies', 'filesystem', 'indexdb', 'localstorage', 'shadercache', 'websql', 'serviceworkers', 'cachestorage']
      }).then(() => {
        console.log(`[security] cleared incognito ephemeral partition session data for window: ${windowId}`);
      }).catch((err) => {
        console.error(`[security] failed to clear incognito session:`, err);
      });
    }
  });

  // Window state event listeners to sync with React store
  const sendWindowState = () => {
    if (win.isDestroyed()) return;
    win.webContents.send(IPC.WindowStateChanged, {
      isMaximized: win.isMaximized(),
      isFullScreen: win.isFullScreen(),
    });
  };
  win.on('maximize', () => {
    sendWindowState();
    manager?.updateActiveBounds(windowId);
  });
  win.on('unmaximize', () => {
    sendWindowState();
    manager?.updateActiveBounds(windowId);
  });
  win.on('enter-full-screen', () => {
    sendWindowState();
    manager?.updateActiveBounds(windowId);
  });
  win.on('leave-full-screen', () => {
    sendWindowState();
    manager?.updateActiveBounds(windowId);
  });
  win.on('resize', () => {
    manager?.updateActiveBounds(windowId);
  });

  win.webContents.on('did-finish-load', () => {
    console.log('[debug] main window did-finish-load');
  });
  win.webContents.on('did-fail-load', (e, errorCode, errorDescription) => {
    console.error('[debug] main window did-fail-load:', errorCode, errorDescription);
  });
  win.webContents.on('dom-ready', () => {
    console.log('[debug] main window dom-ready');
  });
  win.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[renderer-console] [level ${level}] ${message} (at ${sourceId}:${line})`);
  });

  if (isDev()) {
    const pwaQuery = isPwa ? `&pwa=true&pwaUrl=${encodeURIComponent(pwaUrl)}` : '';
    win.loadURL(`http://localhost:5173/?windowId=${windowId}&profileId=${profileId}&incognito=${incognito}${pwaQuery}`);
  } else {
    const query: Record<string, string> = { windowId, profileId, incognito: String(incognito) };
    if (isPwa) {
      query.pwa = 'true';
      query.pwaUrl = pwaUrl;
    }
    win.loadFile(path.join(__dirname, '..', '..', 'renderer', 'index.html'), {
        query
    });
  }

  // Window-level navigation hardening
  win.webContents.on('will-navigate', (e, url) => {
    const allowed =
      (isDev() && url.startsWith('http://localhost:5173')) ||
      url.startsWith('file://') ||
      url === 'about:blank';
    if (!allowed) {
      console.warn('[security] blocked shell will-navigate:', url);
      e.preventDefault();
    }
  });

  win.webContents.on('will-redirect', (e, url) => {
    const allowed =
      (isDev() && url.startsWith('http://localhost:5173')) ||
      url.startsWith('file://') ||
      url === 'about:blank';
    if (!allowed) {
      console.warn('[security] blocked shell will-redirect:', url);
      e.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return { action: 'deny' };
    }
    const safeExternal = ['http:', 'https:', 'mailto:'].includes(parsed.protocol);
    if (safeExternal) {
        shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  // Shell renderer crash recovery
  win.webContents.on('render-process-gone', (_e, details) => {
    console.error('[crash] shell renderer gone:', details.reason);
    if (win.isDestroyed()) return;
    if (details.reason === 'clean-exit') return;
    try {
      if (isDev()) win.loadURL(`http://localhost:5173/?windowId=${windowId}`);
      else win.loadFile(path.join(__dirname, '..', '..', 'renderer', 'index.html'), { query: { windowId } });
    } catch (err) {
      console.error('shell reload failed:', err);
    }
  });

  win.webContents.on('unresponsive', () => {
    console.warn('[shell] unresponsive');
  });

  return win;
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(() => {
  try {
    logInfo('app ready — beginning initialization', { electron: process.versions.electron });
    try {
      getAppKey();
    } catch (err) {
      console.warn('[security] app key init failed:', err);
    }

    applySessionSecurity('default', session.defaultSession);

    // Initialize adblock engine
    getAdblockEngine().initialize().catch(err => {
      console.error('[main] Failed to initialize adblock engine:', err);
    });

    // Initialize extension runtime
    getExtensionRuntime('default').initialize().catch(err => {
      console.error('[main] Failed to initialize extension runtime:', err);
    });

    app.on('web-contents-created', (event, contents) => {
      contents.on('will-attach-webview', (e, webPreferences, params) => {
        // Always block webview attachment for security
        e.preventDefault();
      });

      contents.setWindowOpenHandler(({ url }) => {
        // Allow only known secure protocols for external window opens if they slip past the BrowserView handler
        try {
          const parsed = new URL(url);
          if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
            shell.openExternal(url).catch(() => {});
          }
        } catch {}
        return { action: 'deny' };
      });
    });

    // Load persisted extensions on boot
    try {
      const { getAllExtensionsFromDb, updateExtensionWarnings } = require('./db/extensions');
      const savedExtensions = getAllExtensionsFromDb('default');
      for (const ext of savedExtensions) {
        if (ext.enabled === false) continue;
        session.defaultSession.loadExtension(ext.path, { allowFileAccess: true })
          .then(() => {
            updateExtensionWarnings('default', ext.id, []);
          })
          .catch((err) => {
            console.warn(`Failed to load persisted extension ${ext.name} (${ext.id}) at ${ext.path}:`, err);
            updateExtensionWarnings('default', ext.id, [err instanceof Error ? err.message : String(err)]);
          });
      }
    } catch (err) {
      console.error('Failed to load persisted extensions:', err);
    }

    // Singleton managers handle all windows
    console.log('[debug] creating BrowserViewManager...');
    manager = new BrowserViewManager();
    console.log('[debug] BrowserViewManager created');
    terminals = new TerminalManager();
    console.log('[debug] TerminalManager created');

    // Initialize modular services
    hardwareChooserService.init();

    setOnBlockedRequestCallback((webContentsId, domain) => {    manager?.incrementBlockedCount(webContentsId);
      manager?.incrementBlockedDomain(domain);
    });

    setGetOriginForWebContents((wcId) => {
      const tabId = manager?.findTabByWebContentsId(wcId);
      if (!tabId) return '';
      const rec = manager?.getTabRecord(tabId);
      if (!rec) return '';
      const url = rec.view ? rec.view.webContents.getURL() : rec.snapshotUrl;
      try {
        return new URL(url).hostname;
      } catch {
        return '';
      }
    });

    // Register IPC handlers BEFORE the first window loads so the renderer's
    // boot-time invokes (getSettings, getTabsForWindow, ...) can never race
    // ahead of handler registration and reject with "no handler registered".
    registerIpcHandlers(windows, manager, terminals);
    registerUpdater(windows);
    startMemoryPolling(windows, manager);

    console.log('[debug] calling createWindow...');
    createWindow();
    console.log('[debug] createWindow() returned');

    setInterval(() => {
      const allWindows = BrowserWindow.getAllWindows();
      console.log('[debug] diagnostics - window count:', allWindows.length);
      allWindows.forEach(w => {
        console.log('[debug] diagnostics - window ID:', w.id, 'visible:', w.isVisible(), 'bounds:', JSON.stringify(w.getBounds()), 'minimized:', w.isMinimized(), 'focused:', w.isFocused());
      });
    }, 2000);

    syncScheduler = new SyncScheduler(() => manager?.getAllTabs() || []);
    syncScheduler.start();

    app.on('second-instance', () => {
      const firstWin = windows.values().next().value;
      if (firstWin) {
        if (firstWin.isMinimized()) firstWin.restore();
        firstWin.focus();
      } else {
          createWindow();
      }
    });

    app.on('activate', () => {
      if (windows.size === 0) {
        createWindow();
      }
    });
  } catch (err) {
    console.error('[main] Fatal error during app initialization:', err);
    logError('Fatal error during app initialization', err instanceof Error ? err.stack : String(err));
  }
});

app.on('child-process-gone', (_e, details) => {
  console.warn('[child-process-gone]', details.type, details.reason, 'exit', details.exitCode);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !(global as any).backgroundAppsEnabled) {
    app.quit();
  }
});

app.on('before-quit', () => {
  unregisterIpcHandlers();
  unregisterUpdater();
  stopMemoryPolling();
  syncScheduler?.stop();
  syncScheduler = null;
  terminals?.stopAll();
  manager?.closeAll();
  manager = null;
  terminals = null;
  windows.clear();
  closeDatabase();
});

export function getWindowById(id: string): Electron.BrowserWindow | undefined {
    return windows.get(id);
}
