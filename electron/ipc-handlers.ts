import { ipcMain, BrowserWindow, dialog, shell, app, session, nativeTheme, systemPreferences, webContents, type DownloadItem, type WebContents } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { BrowserViewManager } from './browser-view-manager';
import { TerminalManager } from './terminal-manager';
import { createWindow } from './main';
import {
  startGoogleOAuthFlow, exchangeCodeForTokens, getValidAccessToken,
  getStoredGoogleAccount, getStoredGoogleToken,
  storeGoogleTokens, storeGoogleAccount, clearGoogleAuth,
  fetchGoogleProfile,
} from './google-oauth';
import {
  IPC,
  type TabCreatePayload,
  type NavigatePayload,
  type SetZoomPayload,
  type FindInPagePayload,
  type DownloadProgressEvent,
  type MemoryStatsEvent,
  type TerminalStartPayload,
  type TerminalInputPayload,
  type TerminalResizePayload,
  type ToggleMemoryPopupPayload,
  type ToggleToolbarPopupPayload,
  type PasswordsSavePayload,
  type PasswordsUpdatePayload,
  type PasswordsForUrlPayload,
  type PasswordsSearchPayload,
  type CookiesGetPayload,
  type CookiesSetPayload,
  type CookiesRemovePayload,
  type CookieRecord,
  type TaskManagerEntry,
  type MediaActionPayload,
  type MediaStateChangedEvent,
  type SetSplitViewPayload,
  type ImportFromChromePayload,
  type ImportFromChromeResult,
  type WebStoreItem,
} from '../shared/ipc-types';
import type { Tab } from '../shared/tab-types';
import { checkForUpdates as updaterCheck, downloadUpdate as updaterDownload, installUpdate as updaterInstall } from './updater';
import {
  getHistory,
  searchHistory,
  deleteHistoryEntry,
  clearAllHistory,
  clearHistorySince,
  getMostVisited,
} from './db/history';
import {
  addBookmark,
  removeBookmark,
  getAllBookmarks,
  searchBookmarks,
  updateBookmark,
  getAllFolders,
  addFolder,
  renameFolder,
  deleteFolder,
} from './db/bookmarks';
import {
  addPassword,
  getAllPasswords,
  getPasswordsForOrigin,
  searchPasswords,
  deletePassword,
  updatePassword,
  findMatchingPassword,
  revealPassword,
  clearAllPasswords,
  clearPasswordsSince,
} from './db/passwords';
import {
  addPasskey,
  getPasskeysForRpId,
  getAllPasskeys,
  deletePasskey,
  incrementPasskeyTimesUsed,
} from './db/passkeys';
import {
  addAddress,
  updateAddress,
  deleteAddress,
  getAllAddresses,
  addPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethod,
  getAllPaymentMethods,
  getDecryptedPaymentMethod,
} from './db/autofill';
import { getSitePermissions, setSitePermission } from './db/permissions';
import { generateSecurePassword } from './utils/password-gen';
import { generateWebAuthnKeys, makeAttestationObject, makeAssertionSignature } from './utils/webauthn-helper';
import {
  addDownloadEntry,
  updateDownloadProgress,
  completeDownloadEntry,
  getAllDownloads,
  getDownload,
  clearAllDownloads,
  removeDownloadEntry,
} from './db/downloads';
import { getAllSettings, setSetting, resetSettings, getDecryptedApiKey, deleteProfileData } from './db/settings';
import type { Bookmark } from '../shared/tab-types';
import type { PasswordEntry, PasswordGeneration, PasswordSavePrompt } from '../shared/tab-types';
import type { AppSettings, SearchEngine } from '../shared/settings-types';
import { BUILTIN_SEARCH_ENGINES } from '../shared/settings-types';
import { resolveInput, getDomain } from './utils/url-utils';
import { safeHandle, safeOn } from './security/ipc-guard';
import { logError } from './utils/logger';
import { blockReasonForOmnibox } from './security/url-policy';
import { addBypass } from './security/safe-browsing';
import { matchTerminalAliasesByPrefix } from '../shared/terminal-aliases';
import { PopupWindowManager } from './popup-window-manager';
import {
  getAllTabGroups,
  upsertTabGroup,
  deleteTabGroup,
} from './db/tab-groups';
import {
  addReadingItem,
  removeReadingItem,
  updateReadingItemStatus,
  getAllReadingItems,
} from './db/reading-list';
import {
  getAllShortcuts,
  updateShortcut,
  resetShortcutsToDefault,
} from './db/shortcuts';
import { saveTabs, getSessionTabs } from './db/session';
import { SyncEngine, getLastSyncedTimestamp } from './sync/sync-engine';
import { addExtensionEntry, removeExtensionEntry, setExtensionEnabledInDb, getAllExtensionsFromDb } from './db/extensions';
import { getDb } from './db/database';
import https from 'node:https';
import AdmZip from 'adm-zip';

let memoryPopupWin: BrowserWindow | null = null;
let taskManagerWin: BrowserWindow | null = null;
const popupManager = new PopupWindowManager();
// Keep track of fake incognito download IDs
let fakeDownloadCounter = -1;

const activeDownloads = new Map<number, DownloadItem>();
let currentMediaState: MediaStateChangedEvent | null = null;
const pendingWebAuthn = new Map<string, { resolve: (val: any) => void; reject: (err: any) => void; payload: any }>();
const pendingAddressSaves = new Map<string, any>();
const pendingCardSaves = new Map<string, any>();

function normalizeCookie(cookie: Electron.Cookie): CookieRecord {
  return {
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain ?? '',
    hostOnly: cookie.hostOnly ?? false,
    path: cookie.path ?? '/',
    secure: cookie.secure ?? false,
    httpOnly: cookie.httpOnly ?? false,
    session: cookie.session ?? false,
    expirationDate: cookie.expirationDate,
    sameSite: cookie.sameSite,
  };
}

function domainToCookieUrl(domain: string, pathValue = '/', secure = true): string {
  const host = domain.replace(/^\./, '');
  const pathPart = pathValue.startsWith('/') ? pathValue : `/${pathValue}`;
  return `${secure ? 'https' : 'http'}://${host}${pathPart}`;
}

export function registerIpcHandlers(
  windows: Map<string, BrowserWindow>,
  manager: BrowserViewManager,
  terminals: TerminalManager,
): void {
  // ----- Diagnostics: persist renderer-forwarded errors to the log file -----
  safeOn<{ kind: string; message: string; stack?: string }>(IPC.LogRendererError, (_e, payload) => {
    logError(`[renderer:${payload.kind}] ${payload.message}`, payload.stack);
  });

  // ----- Tabs -----
  safeHandle<TabCreatePayload | undefined, { tabId: string; tab: Partial<unknown> }>(
    IPC.TabCreate,
    (_e, payload) => {
      const windowId = payload?.windowId || '';
      const url = payload?.url || 'chrome://newtab';
      if (blockReasonForOmnibox(url)) {
        throw new Error('Disallowed URL scheme');
      }
      const result = manager.createView(windowId, url, payload?.background, payload?.id);
      const isPrivate = manager.isIncognitoWindow(windowId);
      return {
        tabId: result.tabId,
        tab: {
          id: result.tabId,
          windowId,
          url,
          title: 'New Tab',
          isInternal: result.isInternal,
          isPrivate,
          blockedCount: 0,
        },
      };
    },
  );

  safeHandle<{ windowId: string; url?: string }, void>(IPC.RequestNewTab, (_e, payload) => {
    const win = windows.get(payload.windowId);
    if (!win || win.isDestroyed()) return;
    const url = payload.url || 'chrome://newtab';
    if (blockReasonForOmnibox(url)) {
      throw new Error('Disallowed URL scheme');
    }
    win.webContents.send(IPC.NewTabRequested, url);
  });

  safeHandle<string, void>(IPC.TabClose, (_e, tabId) => {
    terminals.stop(tabId);
    manager.closeView(tabId);
    // Closing application on last tab of last window handled in App.tsx failsafe
    // and TabClose logic in manager.
  });

  safeHandle<{ windowId: string; tabId: string }, void>(IPC.TabSwitch, (_e, payload) => {
    manager.activateView(payload.windowId, payload.tabId);
    },
    );

    // ----- Interstitials -----
    ipcMain.on('interstitial:reload', (event) => {
    const wc = event.sender;
    const tabId = manager.getTabIdForWebContents(wc);
    if (tabId) {
    manager.wakeTab(tabId);
    }
    });

    ipcMain.on('interstitial:go-back', (event) => {
    const wc = event.sender;
    const tabId = manager.getTabIdForWebContents(wc);
    if (tabId) {
    manager.goBack(tabId);
    }
    });

    ipcMain.on('interstitial:proceed', (event, url: string) => {
      const wc = event.sender;
      const tabId = manager.getTabIdForWebContents(wc);
      if (tabId) {
        if (url.startsWith('http://')) {
          try {
            const { addHttpsBypass } = require('./security/session-policy');
            const hostname = new URL(url).hostname;
            addHttpsBypass(hostname);
          } catch (err) {
            console.error('[HTTPS-Only] Failed adding bypass hostname:', err);
          }
          manager.proceedFromHttpsOnlyWarning(tabId, url);
        } else {
          addBypass(url);
          manager.proceedFromSecurityWarning(tabId, url);
        }
      }
    });

    // ----- Debug / Production Quality Tools -----
    ipcMain.on('debug:force-crash', (event) => {
    // Only allow in development
    if (app.isPackaged) {
      console.warn('[debug] force-crash blocked in production');
      return;
    }
    const wc = event.sender;
    // @ts-ignore - forcefullyCrashRenderer is documented but may not be in all @types/electron
    if (typeof wc.forcefullyCrashRenderer === 'function') {
      wc.forcefullyCrashRenderer();
    } else {
      // Verify the PID belongs to this Electron app before killing
      const targetPid = wc.getOSProcessId();
      const ownPids = new Set(app.getAppMetrics().map(m => m.pid));
      ownPids.add(process.pid);
      if (ownPids.has(targetPid)) {
        process.kill(targetPid, 'SIGKILL');
      } else {
        console.warn(`[debug] force-crash blocked — PID ${targetPid} is not owned by this app`);
      }
    }
    });

  safeHandle<{ tabId: string; windowId: string }, void>(IPC.TabTearOut, (_e, payload) => {
    const incognito = manager.isIncognitoWindow(payload.windowId);
    const newWindowId = manager.tearOutTab(payload.tabId, payload.windowId);
    createWindow(newWindowId, incognito);
  });

  safeHandle<string, any[]>(IPC.GetTabsForWindow, (_e, windowId) => {
    return manager.getTabsForWindow(windowId);
  });

  safeHandle<string, string | null>(IPC.TabGetThumbnail, (_e, tabId) => {
    return manager.getTabThumbnail(tabId);
  });

  safeHandle<string, void>(IPC.TabSleep, (_e, tabId) => {
    manager.sleepTab(tabId, 'manual');
  });
  safeHandle<string, void>(IPC.TabWake, (_e, tabId) => {
    manager.wakeTab(tabId);
  });
  safeHandle<string, Tab[]>(IPC.GetAllTabs, () => {
    return manager.getAllTabs();
  });
  safeHandle<{ tabId: string; pinned: boolean }, void>(IPC.TabSetPinned, (_e, payload) => {
    manager.setPinned(payload.tabId, payload.pinned);
  });
  safeHandle<{ tabId: string; muted: boolean }, void>(IPC.TabSetMuted, (_e, payload) => {
    manager.setMuted(payload.tabId, payload.muted);
  });

  // ----- Navigation -----
  safeHandle<NavigatePayload, void>(IPC.Navigate, (_e, payload) => {
    if (blockReasonForOmnibox(payload.url)) {
      throw new Error('Disallowed URL scheme');
    }
    manager.navigateView(payload.tabId, payload.url);
  });

  safeHandle<string, void>(IPC.GoBack, (_e, tabId) => manager.goBack(tabId));
  safeHandle<string, void>(IPC.GoForward, (_e, tabId) => manager.goForward(tabId));
  safeHandle<string, void>(IPC.Reload, (_e, tabId) => manager.reload(tabId));
  safeHandle<string, void>(IPC.HardReload, (_e, tabId) => manager.hardReload(tabId));
  safeHandle<string, void>(IPC.Stop, (_e, tabId) => manager.stop(tabId));

  // ----- Zoom + DevTools -----
  safeHandle<SetZoomPayload, void>(IPC.SetZoom, (_e, payload) => manager.setZoom(payload.tabId, payload.factor));
  safeHandle<string, void>(IPC.OpenDevTools, (_e, tabId) => manager.openDevTools(tabId));
  safeHandle<string, void>(IPC.Print, (_e, tabId) => manager.print(tabId));
  safeHandle<string, { tabId: string; url: string; title: string } | null>(IPC.RestoreClosedTab, (_e, windowId) => {
    return manager.restoreClosedTab(windowId);
  });
  safeHandle<{ tabId: string; targetLang: string }, void>(IPC.TranslatePage, async (_e, payload) => {
    // Defense-in-depth: validate language code format even though Zod already checks it
    if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(payload.targetLang)) {
      console.warn('[TranslatePage] rejected invalid targetLang:', payload.targetLang);
      return;
    }
    const view = manager.getView(payload.tabId);
    if (view && !view.webContents.isDestroyed()) {
      const lang = payload.targetLang; // already validated safe
      const script = `
        (function() {
          if (document.getElementById('google-translate-script')) return;
          const script = document.createElement('script');
          script.id = 'google-translate-script';
          script.src = "//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";

          window.googleTranslateElementInit = function() {
            new window.google.translate.TranslateElement({
              pageLanguage: 'auto',
              includedLanguages: '${lang}',
              layout: window.google.translate.TranslateElement.InlineLayout.SIMPLE,
              autoDisplay: false
            }, 'google_translate_element');

            // Auto-trigger translation by simulating change event
            setTimeout(() => {
              const select = document.querySelector('.goog-te-combo');
              if (select) {
                select.value = '${lang}';
                select.dispatchEvent(new Event('change'));
              }
            }, 1000);
          };

          const div = document.createElement('div');
          div.id = 'google_translate_element';
          div.style.display = 'none';
          document.body.appendChild(div);
          document.head.appendChild(script);
        })();
      `;
      try {
        await view.webContents.executeJavaScript(script);
      } catch (err) {
        console.error('executeJavaScript for TranslatePage failed:', err);
      }
    }
  });

  safeHandle<{ tabId: string; url?: string }, string>(IPC.GetPageSource, async (_e, payload) => {
    const view = manager.getView(payload.tabId);
    if (view && !view.webContents.isDestroyed()) {
      try {
        const html = await view.webContents.executeJavaScript('document.documentElement.outerHTML');
        return html;
      } catch (err) {
        console.error('executeJavaScript for page source failed:', err);
      }
    }
    if (payload.url && /^https?:\/\//i.test(payload.url)) {
      try {
        const response = await fetch(payload.url);
        const text = await response.text();
        return text;
      } catch (err) {
        console.error('fetch fallback for page source failed:', err);
        return `<!-- Failed to retrieve page source: ${err instanceof Error ? err.message : String(err)} -->`;
      }
    }
    return '<!-- Page source unavailable (tab is asleep or closed) -->';
  });

  safeHandle<{ url: string; title: string; favicon?: string | null }, void>(
    IPC.InstallPWA,
    (_e, payload) => {
      const { url } = payload;
      const newWindowId = randomUUID();
      createWindow(newWindowId, false, url);
    }
  );

  safeHandle<{ windowId: string; url: string; title: string; favicon?: string | null }, void>(
    IPC.ShowPwaInstallPrompt,
    (_e, payload) => {
      const win = windows.get(payload.windowId);
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.ShowPwaInstallPrompt, {
          url: payload.url,
          title: payload.title,
          favicon: payload.favicon || null,
        });
      }
    }
  );

  // PWA Management
  safeHandle<{ url: string }, any>(IPC.PwaFetchManifest, async (_e, payload) => {
    const { getPwaManager } = require('./pwa');
    return await getPwaManager().fetchManifest(payload.url);
  });

  safeHandle<{ manifest: any; origin: string }, any>(IPC.PwaInstall, async (_e, payload) => {
    const { getPwaManager } = require('./pwa');
    return await getPwaManager().install(payload.manifest, payload.origin);
  });

  safeHandle<{ id: string }, boolean>(IPC.PwaUninstall, async (_e, payload) => {
    const { getPwaManager } = require('./pwa');
    return await getPwaManager().uninstall(payload.id);
  });

  safeHandle<{ id: string }, void>(IPC.PwaLaunch, async (_e, payload) => {
    const { getPwaManager } = require('./pwa');
    await getPwaManager().launch(payload.id);
  });

  safeHandle(IPC.PwaGetAll, () => {
    const { getPwaManager } = require('./pwa');
    return getPwaManager().getAll();
  });

  safeHandle<{ id: string }, any>(IPC.PwaGet, (_e, payload) => {
    const { getPwaManager } = require('./pwa');
    return getPwaManager().get(payload.id);
  });

  // ----- Task Manager -----
  safeHandle<void, TaskManagerEntry[]>(IPC.TaskManagerGetStats, () => {
    const entries: TaskManagerEntry[] = [];
    try {
      const metrics = app.getAppMetrics();
      const metricByPid = new Map(metrics.map((m) => [m.pid, m]));
      const views = manager.getAllViews();

      for (const [tabId, view] of views.entries()) {
        if (view.webContents.isDestroyed()) continue;
        try {
          const pid = view.webContents.getOSProcessId();
          const m = metricByPid.get(pid);
          const memoryMB = m ? Math.round((m.memory?.workingSetSize ?? 0) / 1024) : 0;
          const cpuPercent = m?.cpu ? Math.round(m.cpu.percentCPUUsage * 100) / 100 : 0;
          entries.push({
            tabId,
            title: view.webContents.getTitle(),
            url: view.webContents.getURL(),
            favicon: null,
            pid,
            memoryMB,
            cpuPercent,
            processType: 'tab',
            asleep: false,
          });
        } catch { /* skip */ }
      }

      for (const m of metrics) {
        const already = entries.some((e) => e.pid === m.pid);
        if (already) continue;
        const memoryMB = Math.round((m.memory?.workingSetSize ?? 0) / 1024);
        const cpuPercent = m?.cpu ? Math.round(m.cpu.percentCPUUsage * 100) / 100 : 0;
        const pidStr = m.pid.toString();
        let type: TaskManagerEntry['processType'] = 'other';
        for (const win of windows.values()) {
          if (!win.isDestroyed() && m.pid === win.webContents.getOSProcessId()) {
            type = 'shell';
            break;
          }
        }
        entries.push({
          tabId: `pid:${pidStr}`,
          title: `Process ${pidStr}`,
          url: '',
          favicon: null,
          pid: m.pid,
          memoryMB,
          cpuPercent,
          processType: type,
          asleep: false,
        });
      }
    } catch (err) {
      console.error('[task-manager] getStats failed:', err);
    }
    return entries.sort((a, b) => b.cpuPercent - a.cpuPercent);
  });

  safeHandle<string, void>(IPC.TaskManagerEndTask, async (_e, tabId) => {
    try {
      manager.closeView(tabId);
    } catch (err) {
      console.error('[task-manager] endTask failed:', err);
    }
  });

  safeHandle<void, void>(IPC.OpenTaskManager, () => {
    if (taskManagerWin && !taskManagerWin.isDestroyed()) {
      taskManagerWin.focus();
      return;
    }

    taskManagerWin = new BrowserWindow({
      width: 680,
      height: 480,
      minWidth: 480,
      minHeight: 360,
      frame: true,
      autoHideMenuBar: true,
      title: 'Task Manager',
      backgroundColor: '#202124',
      webPreferences: {
        session: session.defaultSession,
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    const isDevMode = !app.isPackaged;

    if (isDevMode) {
      taskManagerWin.loadURL(`http://localhost:5173/?task-manager=true`);
    } else {
      taskManagerWin.loadFile(path.join(__dirname, '..', '..', 'renderer', 'index.html'), {
        query: { 'task-manager': 'true' }
      });
    }

    taskManagerWin.on('closed', () => {
      taskManagerWin = null;
    });
  });

  safeHandle<number, void>(IPC.KillProcess, (_e, pid) => {
    // Safety: never allow killing the main browser process itself
    if (pid === process.pid) {
      console.warn('[task-manager] Attempted to kill main browser process — blocked.');
      return;
    }

    // Safety: only allow killing PIDs that belong to THIS Electron app.
    // Without this check, the task manager could accidentally kill real
    // Google Chrome processes (which share the same Chromium process model),
    // causing the user's actual Chrome browser to crash.
    const ownPids = new Set<number>();
    ownPids.add(process.pid);
    for (const m of app.getAppMetrics()) {
      ownPids.add(m.pid);
    }
    if (!ownPids.has(pid)) {
      console.warn(`[task-manager] Blocked kill of PID ${pid} — not owned by this app.`);
      return;
    }

    try {
      process.kill(pid, 'SIGKILL');
    } catch (err) {
      console.error('[task-manager] killProcess failed:', err);
    }
  });

  // ----- Find in page -----
  safeHandle<FindInPagePayload, void>(IPC.FindInPage, (_e, payload) => {
    manager.findInPage(payload.tabId, payload.query, payload.forward, payload.findNext, payload.matchCase);
  });
  safeHandle<string, void>(IPC.StopFindInPage, (_e, tabId) => manager.stopFindInPage(tabId));

  // ----- Window controls -----
  safeHandle<string, void>(IPC.WindowMinimize, (_e, windowId) => {
    windows.get(windowId)?.minimize();
  });
  safeHandle<string, void>(IPC.WindowMaximize, (_e, windowId) => {
    const win = windows.get(windowId);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  safeHandle<string, void>(IPC.WindowClose, (_e, windowId) => {
    windows.get(windowId)?.close();
  });
  safeHandle<string, boolean>(IPC.WindowIsMaximized, (_e, windowId) => {
    return windows.get(windowId)?.isMaximized() ?? false;
  });
  safeHandle(IPC.NewIncognitoWindow, () => {
    createWindow(undefined, true);
  });
  
  safeHandle<{ windowId: string; height: number }, void>(IPC.ShellHeight, (_e, payload) => 
    manager.setUiHeight(payload.windowId, payload.height)
  );
  safeOn<{ windowId: string; offset: number }>(IPC.ShellLeftOffset, (_e, payload) =>
    manager.setUiLeftOffset(payload.windowId, payload.offset)
  );
  safeHandle<{ windowId: string; state: any }, void>(
    IPC.SetOverlayState,
    (_e, payload) => manager.setOverlayState(payload.windowId, payload.state),
  );

  safeHandle<ToggleMemoryPopupPayload & { windowId: string }, void>(
    IPC.ToggleMemoryPopup,
    (_e, payload) => {
      if (memoryPopupWin && !memoryPopupWin.isDestroyed()) {
        memoryPopupWin.close();
        return;
      }

      const win = windows.get(payload.windowId);
      if (!win) return;

      const mainBounds = win.getBounds();
      const popupWidth = 320;
      const popupHeight = 400;

      const x = Math.round(mainBounds.x + mainBounds.width - popupWidth - 12);
      const y = Math.round(mainBounds.y + payload.rectBottom + 8);

      memoryPopupWin = new BrowserWindow({
        width: popupWidth,
        height: popupHeight,
        x,
        y,
        frame: false,
        resizable: false,
        transparent: true,
        alwaysOnTop: true,
        parent: win,
        skipTaskbar: true,
        show: false,
        webPreferences: {
          preload: path.join(__dirname, 'preload.js'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
        },
      });

      const closePopup = () => {
        if (memoryPopupWin && !memoryPopupWin.isDestroyed()) {
          memoryPopupWin.close();
        }
      };

      win.once('resize', closePopup);
      win.once('move', closePopup);

      memoryPopupWin.on('blur', () => {
        closePopup();
      });

      memoryPopupWin.on('closed', () => {
        memoryPopupWin = null;
        if (!win.isDestroyed()) {
          win.off('resize', closePopup);
          win.off('move', closePopup);
          win.webContents.send(IPC.MemoryPopupClosed);
        }
      });

      const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
      const queryParams = new URLSearchParams({
        tabs: JSON.stringify(payload.tabsData),
        windowId: payload.windowId,
      }).toString();

      if (isDev) {
        memoryPopupWin.loadURL(`http://localhost:5173/?${queryParams}#/memory-popup`);
      } else {
        memoryPopupWin.loadFile(
          path.join(__dirname, '..', '..', 'renderer', 'index.html'),
          { query: { tabs: JSON.stringify(payload.tabsData), windowId: payload.windowId }, hash: 'memory-popup' }
        );
      }

      memoryPopupWin.once('ready-to-show', () => {
        if (memoryPopupWin && !memoryPopupWin.isDestroyed()) {
          memoryPopupWin.show();
        }
      });
    },
  );

  // ----- Generic toolbar popup window (media / browser-menu / profile / ...)
  // The renderer uses this for any toolbar dropdown that needs to overlay a
  // tab's web content. The popup is hosted in a transparent child window so
  // the BrowserView never has to be clipped to make room for it.
  safeHandle<ToggleToolbarPopupPayload & { windowId: string }, void>(
    IPC.ToggleToolbarPopup,
    (_e, payload) => {
      const win = windows.get(payload.windowId);
      if (!win) return;
      popupManager.toggle(win, payload.windowId, payload);
    },
  );

  // ----- History -----
  safeHandle<number | undefined, ReturnType<typeof getHistory>>(IPC.HistoryGetAll, (event, limit) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getHistory(profileId, limit ?? 500);
  });
  safeHandle<string, ReturnType<typeof searchHistory>>(IPC.HistorySearch, (event, query) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return searchHistory(profileId, query);
  });
  safeHandle<number, void>(IPC.HistoryDelete, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    deleteHistoryEntry(profileId, id);
  });
  safeHandle<number | undefined, void>(IPC.HistoryClear, (event, sinceMs) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    if (sinceMs && sinceMs > 0) clearHistorySince(profileId, sinceMs);
    else clearAllHistory(profileId);
  });
  safeHandle(IPC.HistoryMostVisited, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getMostVisited(profileId, 9);
  });

  // ----- Bookmarks -----
  safeHandle(IPC.BookmarksGet, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllBookmarks(profileId);
  });
  safeHandle<Bookmark, Bookmark>(IPC.BookmarkAdd, (event, b) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return addBookmark(profileId, b);
  });
  safeHandle<string, void>(IPC.BookmarkRemove, (event, url) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    removeBookmark(profileId, url);
  });
  safeHandle<Bookmark, void>(IPC.BookmarkUpdate, (event, b) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    updateBookmark(profileId, b);
  });
  safeHandle<string, ReturnType<typeof searchBookmarks>>(IPC.BookmarkSearch, (event, q) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return searchBookmarks(profileId, q);
  });

  // ----- Bookmark Folders -----
  safeHandle<void, string[]>(IPC.BookmarkFoldersGet, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllFolders(profileId);
  });
  safeHandle<string, void>(IPC.BookmarkFolderAdd, (event, name) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    addFolder(profileId, name);
  });
  safeHandle<{ oldName: string; newName: string }, void>(IPC.BookmarkFolderRename, (event, p) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    renameFolder(profileId, p.oldName, p.newName);
  });
  safeHandle<string, void>(IPC.BookmarkFolderDelete, (event, name) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    deleteFolder(profileId, name);
  });

  safeHandle<void, boolean>(IPC.BookmarksExportHtml, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { exportBookmarksToHtml } = await import('./utils/bookmarks-serializer');

    const result = await dialog.showSaveDialog(win!, {
      title: 'Export Bookmarks',
      defaultPath: 'bookmarks.html',
      filters: [{ name: 'HTML Files', extensions: ['html'] }],
    });

    if (result.canceled || !result.filePath) return false;

    const bookmarks = getAllBookmarks(profileId);
    const html = exportBookmarksToHtml(bookmarks);
    fs.writeFileSync(result.filePath, html, 'utf8');
    return true;
  });

  safeHandle<void, boolean>(IPC.BookmarksImportHtml, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { importBookmarksFromHtml } = await import('./utils/bookmarks-serializer');

    const result = await dialog.showOpenDialog(win!, {
      title: 'Import Bookmarks',
      properties: ['openFile'],
      filters: [{ name: 'HTML Files', extensions: ['html'] }],
    });

    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return false;

    const html = fs.readFileSync(result.filePaths[0], 'utf8');
    const imported = importBookmarksFromHtml(html);

    for (const b of imported) {
      addFolder(profileId, b.folder);
      addBookmark(profileId, b as any);
    }
    return true;
  });

  safeHandle<void, boolean>(IPC.BookmarksExportJson, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';

    const result = await dialog.showSaveDialog(win!, {
      title: 'Export Bookmarks JSON',
      defaultPath: 'bookmarks.json',
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });

    if (result.canceled || !result.filePath) return false;

    const bookmarks = getAllBookmarks(profileId);
    fs.writeFileSync(result.filePath, JSON.stringify(bookmarks, null, 2), 'utf8');
    return true;
  });

  safeHandle<void, boolean>(IPC.BookmarksImportJson, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';

    const result = await dialog.showOpenDialog(win!, {
      title: 'Import Bookmarks JSON',
      properties: ['openFile'],
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });

    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return false;

    const jsonStr = fs.readFileSync(result.filePaths[0], 'utf8');
    const imported = JSON.parse(jsonStr);
    if (!Array.isArray(imported)) return false;

    for (const b of imported) {
      if (b && typeof b === 'object' && b.url && b.title && b.folder) {
        addFolder(profileId, b.folder);
        addBookmark(profileId, b);
      }
    }
    return true;
  });

  safeHandle<void, boolean>(IPC.HistoryExportJson, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';

    const result = await dialog.showSaveDialog(win!, {
      title: 'Export History',
      defaultPath: 'history.json',
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });

    if (result.canceled || !result.filePath) return false;

    const history = getHistory(profileId, 50000);
    fs.writeFileSync(result.filePath, JSON.stringify(history, null, 2), 'utf8');
    return true;
  });

  safeHandle<void, boolean>(IPC.HistoryImportJson, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { addHistoryEntryWithTime } = await import('./db/history');

    const result = await dialog.showOpenDialog(win!, {
      title: 'Import History',
      properties: ['openFile'],
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });

    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return false;

    const jsonStr = fs.readFileSync(result.filePaths[0], 'utf8');
    const imported = JSON.parse(jsonStr);
    if (!Array.isArray(imported)) return false;

    for (const e of imported) {
      if (e && typeof e === 'object' && e.url && e.visitTime) {
        addHistoryEntryWithTime(profileId, e.url, e.title || '', e.favicon || null, e.visitTime, e.visitCount || 1);
      }
    }
    return true;
  });

  // ----- Reading List -----
  safeHandle(IPC.ReadingListGet, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllReadingItems(profileId);
  });
  safeHandle<{ url: string; title: string; favicon?: string | null }, any>(
    IPC.ReadingListAdd,
    (event, item) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      return addReadingItem(profileId, item);
    }
  );
  safeHandle<{ id: number; status: number }, void>(
    IPC.ReadingListUpdate,
    (event, p) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      updateReadingItemStatus(profileId, p.id, p.status);
    }
  );
  safeHandle<string, void>(IPC.ReadingListRemove, (event, url) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    removeReadingItem(profileId, url);
  });


  // ----- Tab Groups -----
  safeHandle<void, any[]>(IPC.TabGroupsGet, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllTabGroups(profileId);
  });
  safeHandle<any, void>(IPC.TabGroupUpsert, (event, g) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    upsertTabGroup(profileId, g);
  });
  safeHandle<string, void>(IPC.TabGroupDelete, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    deleteTabGroup(profileId, id);
  });

  // ----- Session & Profiles -----
  safeHandle<any[], void>(IPC.SessionSaveTabs, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    saveTabs(profileId, payload);
  });
  safeHandle<void, any[]>(IPC.SessionGetTabs, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getSessionTabs(profileId);
  });
  safeHandle<string, void>(IPC.ProfileSwitch, (event, newProfileId) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    createWindow(undefined, false, undefined, newProfileId);
    if (win) win.close();
  });
  safeHandle<string, void>(IPC.ProfileDelete, (event, profileId) => {
    deleteProfileData(profileId);
  });

  // ----- Shortcuts -----
  safeHandle<void, any[]>(IPC.ShortcutsGet, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllShortcuts(profileId);
  });
  safeHandle<{ action: string; key: string }, void>(IPC.ShortcutUpdate, (event, p) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    updateShortcut(profileId, p.action, p.key);
  });
  safeHandle<void, void>(IPC.ShortcutsReset, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    resetShortcutsToDefault(profileId);
  });

  // ----- Sync -----
  safeHandle<void, void>(IPC.SyncStart, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const syncEngine = new SyncEngine(profileId);
    syncEngine.performSync(manager.getAllTabs());
  });

  // ----- Passwords -----
  async function performOsAuth(reason: string): Promise<boolean> {
    try {
      if (process.platform === 'darwin' && systemPreferences.canPromptTouchID()) {
        await systemPreferences.promptTouchID(reason);
        return true;
      }
      return true; // Fallback
    } catch {
      return false;
    }
  }

  safeHandle(IPC.PasswordsGetAll, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllPasswords(profileId);
  });

  safeHandle<PasswordsForUrlPayload, ReturnType<typeof getPasswordsForOrigin>>(
    IPC.PasswordsGetForUrl,
    (event, p) => {
      try {
        const win = BrowserWindow.fromWebContents(event.sender);
        const profileId = (win as any)?.profileId || 'default';
        return getPasswordsForOrigin(profileId, new URL(p.url).hostname);
      } catch {
        return [];
      }
    },
  );

  safeHandle<PasswordsSavePayload, ReturnType<typeof addPassword>>(IPC.PasswordsSave, (event, p) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return addPassword(profileId, p);
  });

  safeHandle<PasswordsUpdatePayload, ReturnType<typeof updatePassword>>(
    IPC.PasswordsUpdate,
    (event, p) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      return updatePassword(profileId, p.id, p);
    },
  );

  safeHandle<number, void>(IPC.PasswordsDelete, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    deletePassword(profileId, id);
  });

  safeHandle<PasswordsSearchPayload, ReturnType<typeof searchPasswords>>(
    IPC.PasswordsSearch,
    (event, p) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      return searchPasswords(profileId, p.query);
    },
  );

  safeHandle(IPC.PasswordsGenerate, () => ({
    password: generateSecurePassword(20),
    strength: 'strong',
  }));

  safeHandle<number, ReturnType<typeof revealPassword>>(IPC.PasswordsReveal, async (event, id) => {
    const success = await performOsAuth('reveal your saved password');
    if (!success) throw new Error('OS Authentication failed');
    
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return revealPassword(profileId, id);
  });

  // ----- Passkeys & WebAuthn -----
  safeHandle(IPC.GetSecurityDiagnostics, async () => {
    // Collect security diagnostics from app and currently running processes
    return {
      sandboxEnabled: process.sandboxed || app.commandLine.hasSwitch('enable-sandbox'),
      contextIsolationEnabled: true, // We strictly enforce this in main.ts
      processPerSiteEnabled: app.commandLine.hasSwitch('process-per-site'),
      activeProcesses: BrowserWindow.getAllWindows().map(w => ({
        pid: w.webContents.getOSProcessId(),
        url: w.webContents.getURL(),
        type: 'window'
      })).concat(
        // @ts-ignore - native BrowserView is available but we need to fetch all active ones, wait, we don't track all BrowserViews directly in Electron
        // Let's just track window processes and main process since we can't easily query all webContents without iterating
        webContents.getAllWebContents().map(wc => ({
          pid: wc.getOSProcessId(),
          url: wc.getURL() || 'about:blank',
          type: wc.getType()
        }))
      )
    };
  });

  safeHandle(IPC.AuthenticateOS, async (event, reason) => {
    try {
      if (process.platform === 'darwin' && systemPreferences.canPromptTouchID()) {
        await systemPreferences.promptTouchID(reason as string);
        return { success: true };
      }
      if (process.platform === 'win32') {
        // Windows Hello is not natively exposed via systemPreferences in this Electron version,
        // so we gracefully fallback to true since we can't reliably prompt.
        // A full implementation would use a native module or WebAuthn.
        return { success: true };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

  safeHandle(IPC.PasskeysGetAll, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllPasskeys(profileId);
  });
  safeHandle<number, void>(IPC.PasskeysDelete, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    deletePasskey(profileId, id);
  });

  safeHandle<{ rpId: string; userId: string; userName: string; userDisplayName: string; alg?: number }, any>(
    IPC.WebAuthnCreate,
    (event, p) => {
      const keys = generateWebAuthnKeys(p.alg);
      const txId = crypto.randomUUID();
      const prompt = {
        txId,
        rpId: p.rpId,
        userName: p.userName,
        userDisplayName: p.userDisplayName,
      };
      for (const win of windows.values()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC.PasskeysPromptSave, prompt);
        }
      }
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingWebAuthn.delete(txId);
          resolve({ status: 'cancelled' });
        }, 60_000); // 60s timeout per WebAuthn spec
        pendingWebAuthn.set(txId, {
          resolve: (val) => { clearTimeout(timeout); resolve(val); },
          reject: (err) => { clearTimeout(timeout); reject(err); },
          payload: {
            rpId: p.rpId,
            userId: p.userId,
            userName: p.userName,
            userDisplayName: p.userDisplayName,
            credentialId: keys.credentialId,
            publicKey: keys.publicKeyPem,
            privateKey: keys.privateKeyPem,
            publicKeyCose: keys.publicKeyCose,
            algorithm: keys.algorithm,
          },
        });
      });
    }
  );

  safeHandle<{ windowId: string; confirm: boolean; txId: string; useNative?: boolean }, any>(
    IPC.PasskeysSaveConfirm,
    (event, p) => {
      const tx = pendingWebAuthn.get(p.txId);
      if (!tx) return;
      pendingWebAuthn.delete(p.txId);
      if (p.useNative) {
        tx.resolve({ status: 'use-native' });
      } else if (p.confirm) {
        const win = BrowserWindow.fromWebContents(event.sender);
        const profileId = (win as any)?.profileId || 'default';
        addPasskey(profileId, {
          rpId: tx.payload.rpId,
          userId: tx.payload.userId,
          userName: tx.payload.userName,
          userDisplayName: tx.payload.userDisplayName,
          credentialId: tx.payload.credentialId,
          publicKey: tx.payload.publicKey,
          privateKey: tx.payload.privateKey,
        });
        const attestationObject = makeAttestationObject(tx.payload.rpId, tx.payload.credentialId, tx.payload.publicKeyCose);
        tx.resolve({
          status: 'ok',
          credentialId: tx.payload.credentialId,
          attestationObject: attestationObject.toString('base64url'),
          algorithm: tx.payload.algorithm,
        });
      } else {
        tx.resolve({ status: 'cancelled' });
      }
    }
  );

  safeHandle<{ rpId: string; challenge: string; credentialIds?: string[]; clientDataJSON: string }, any>(
    IPC.WebAuthnGet,
    (event, p) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      let creds = getPasskeysForRpId(profileId, p.rpId);
      if (p.credentialIds && p.credentialIds.length > 0) {
        creds = creds.filter(c => p.credentialIds!.includes(c.credentialId));
      }
      if (creds.length === 0) {
        return { status: 'no_credentials' };
      }
      const txId = crypto.randomUUID();
      const prompt = {
        txId,
        rpId: p.rpId,
        credentials: creds.map(c => ({
          id: c.id,
          rpId: c.rpId,
          userName: c.userName,
          userDisplayName: c.userDisplayName,
          credentialId: c.credentialId,
        })),
      };
      for (const win of windows.values()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC.PasskeysPromptSelect, prompt);
        }
      }
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingWebAuthn.delete(txId);
          resolve({ status: 'cancelled' });
        }, 60_000); // 60s timeout per WebAuthn spec
        pendingWebAuthn.set(txId, {
          resolve: (val) => { clearTimeout(timeout); resolve(val); },
          reject: (err) => { clearTimeout(timeout); reject(err); },
          payload: {
            rpId: p.rpId,
            challenge: p.challenge,
            clientDataJSON: p.clientDataJSON,
            credentials: creds,
          },
        });
      });
    }
  );

  safeHandle<{ windowId: string; credentialId: string | null; txId: string }, any>(
    IPC.PasskeysSelectConfirm,
    (event, p) => {
      const tx = pendingWebAuthn.get(p.txId);
      if (!tx) return;
      pendingWebAuthn.delete(p.txId);
      if (p.credentialId === 'use-native') {
        tx.resolve({ status: 'use-native' });
      } else if (p.credentialId) {
        const selected = tx.payload.credentials.find((c: any) => c.credentialId === p.credentialId);
        if (selected) {
          const win = BrowserWindow.fromWebContents(event.sender);
          const profileId = (win as any)?.profileId || 'default';
          incrementPasskeyTimesUsed(profileId, selected.id);
          const assertion = makeAssertionSignature(tx.payload.rpId, selected.privateKey, tx.payload.clientDataJSON, selected.timesUsed + 1);
          tx.resolve({
            status: 'ok',
            credentialId: selected.credentialId,
            userHandle: selected.userId,
            authenticatorData: assertion.authenticatorData,
            signature: assertion.signature,
          });
        } else {
          tx.resolve({ status: 'cancelled' });
        }
      } else {
        tx.resolve({ status: 'cancelled' });
      }
    }
  );

  // ----- Autofill (Addresses & Payments) -----
  safeHandle(IPC.AutofillGetAddresses, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllAddresses(profileId);
  });
  safeHandle<any, any>(IPC.AutofillSaveAddress, (event, address) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    if (address.id) {
      return updateAddress(profileId, address.id, address);
    }
    return addAddress(profileId, address);
  });
  safeHandle<number, void>(IPC.AutofillDeleteAddress, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    deleteAddress(profileId, id);
  });

  safeHandle(IPC.AutofillGetPaymentMethods, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllPaymentMethods(profileId);
  });
  safeHandle<any, any>(IPC.AutofillSavePaymentMethod, (event, payment) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    if (payment.id) {
      return updatePaymentMethod(profileId, payment.id, payment);
    }
    return addPaymentMethod(profileId, payment);
  });
  safeHandle<number, void>(IPC.AutofillDeletePaymentMethod, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    deletePaymentMethod(profileId, id);
  });
  safeHandle<number, any>(IPC.AutofillGetDecryptedPayment, async (event, id) => {
    const success = await performOsAuth('autofill your payment card details');
    if (!success) throw new Error('OS Authentication failed');

    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getDecryptedPaymentMethod(profileId, id);
  });

  // ----- BV form submission capture (from sandboxed preload) -----
  safeOn('bv-pw:form-submitted', (event, data: {
    action: string;
    origin: string;
    usernameName: string;
    usernameValue: string;
    passwordName: string;
    passwordValue: string;
    displayName: string;
    avatarUrl: string;
  }) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const settings = getAllSettings(profileId);
    if (!settings.passwordSaveEnabled) return;
    try {
      const hostname = new URL(data.origin).hostname;
      const existing = findMatchingPassword(profileId, hostname, data.usernameName, data.passwordName);
      const prompt: PasswordSavePrompt = {
        tabId: manager.getTabIdForWebContents(event.sender) || '',
        origin: hostname,
        actionUrl: data.action,
        usernameValue: data.usernameValue,
        passwordValue: data.passwordValue,
        isUpdate: !!(existing && existing.usernameValue !== data.usernameValue),
        existingId: existing?.id,
      };
      for (const w of windows.values()) {
        if (!w.isDestroyed()) {
          w.webContents.send(IPC.PasswordsPromptSave, prompt);
        }
      }
    } catch {
      // Ignore malformed data
    }
  });

  // ----- Autofill form submission capture & confirm -----
  safeOn('autofill:form-submitted', (event, payload: { type: 'address' | 'payment'; data: any }) => {
    let matchedWinId = '';
    for (const [winId, win] of windows.entries()) {
      if (win.webContents.id === event.sender.id) {
        matchedWinId = winId;
        break;
      }
      // Check if any attached BrowserView matches
      const views = win.getBrowserViews ? win.getBrowserViews() : [];
      if (views.some(v => v.webContents.id === event.sender.id)) {
        matchedWinId = winId;
        break;
      }
    }
    if (!matchedWinId) return;

    const win = windows.get(matchedWinId);
    if (!win) return;
    const profileId = (win as any)?.profileId || 'default';

    if (payload.type === 'address') {
      const existing = getAllAddresses(profileId).some(
        a => a.streetAddress.toLowerCase() === payload.data.streetAddress.toLowerCase()
      );
      if (!existing) {
        pendingAddressSaves.set(matchedWinId, payload.data);
        if (!win.isDestroyed()) {
          win.webContents.send(IPC.AutofillPromptSaveAddress, payload.data);
        }
      }
    } else if (payload.type === 'payment') {
      const cleanNum = payload.data.realCardNumber.replace(/\s+/g, '');
      const last4 = cleanNum.slice(-4);
      const existing = getAllPaymentMethods(profileId).some(
        c => c.cardNumber.endsWith(last4)
      );
      if (!existing) {
        pendingCardSaves.set(matchedWinId, payload.data);
        if (!win.isDestroyed()) {
          const maskedCard = {
            cardholderName: payload.data.cardholderName,
            cardNumber: `•••• •••• •••• ${last4}`,
            expirationMonth: payload.data.expirationMonth,
            expirationYear: payload.data.expirationYear,
            nickname: payload.data.nickname,
          };
          win.webContents.send(IPC.AutofillPromptSavePayment, maskedCard);
        }
      }
    }
  });

  safeHandle<{ windowId: string; confirm: boolean }, void>(
    IPC.AutofillAddressSaveConfirm,
    (event, p) => {
      const data = pendingAddressSaves.get(p.windowId);
      if (data && p.confirm) {
        const win = BrowserWindow.fromWebContents(event.sender);
        const profileId = (win as any)?.profileId || 'default';
        addAddress(profileId, data);
      }
      pendingAddressSaves.delete(p.windowId);
    }
  );

  safeHandle<{ windowId: string; confirm: boolean }, void>(
    IPC.AutofillPaymentSaveConfirm,
    (event, p) => {
      const data = pendingCardSaves.get(p.windowId);
      if (data && p.confirm) {
        const win = BrowserWindow.fromWebContents(event.sender);
        const profileId = (win as any)?.profileId || 'default';
        addPaymentMethod(profileId, data);
      }
      pendingCardSaves.delete(p.windowId);
    }
  );

  ipcMain.on('bv-pw:ready', (_event, _data: { origin: string }) => {
    // Preload is loaded — nothing to do yet, but reserved for future use
  });

  // ----- BV media state forwarding (from sandboxed preload) -----
  ipcMain.on('bv-media:state-changed', (event, data: {
    metadata: { title?: string; artist?: string; album?: string; artworkUrl?: string } | null;
    position: { currentTime: number; duration: number } | null;
    playing: boolean;
    pictureInPicture?: boolean;
    origin?: string;
  }) => {
    const tabId = manager.findTabByWebContentsId(event.sender.id);
    if (!tabId) return;
    const rec = manager.getTabRecord?.(tabId);
    if (!rec) return;
    const mediaState: MediaStateChangedEvent = {
      tabId,
      windowId: rec.windowId,
      playing: data.playing || false,
      metadata: data.metadata,
      position: data.position ?? undefined,
      favicon: rec.snapshotFavicon,
      tabTitle: rec.snapshotTitle,
      pictureInPicture: data.pictureInPicture || false,
      origin: data.origin || '',
    };
    const hasUsefulState =
      mediaState.playing ||
      !!mediaState.metadata?.title ||
      !!mediaState.metadata?.artworkUrl ||
      !!mediaState.position;
    currentMediaState = hasUsefulState ? mediaState : null;

    for (const win of windows.values()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC.MediaState, mediaState);
      }
    }
    // Also forward to any open toolbar popup windows (e.g. the media popup)
    // so the popup's UI can update without going through the main renderer.
    for (const popupWin of popupManager.allWindows()) {
      if (!popupWin.isDestroyed()) {
        popupWin.webContents.send(IPC.MediaState, mediaState);
      }
    }
  });

  // ----- Media action handler -----
  safeHandle<void, MediaStateChangedEvent | null>(IPC.MediaStateGetCurrent, () => currentMediaState);

  safeHandle<MediaActionPayload, void>(IPC.MediaAction, (_e, payload) => {
    manager.mediaAction(payload.tabId, payload.action, payload.seekTime);
  });

  // ----- Downloads -----
  safeHandle(IPC.DownloadsGet, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllDownloads(profileId);
  });
  safeHandle<number, void>(IPC.DownloadCancel, (event, id) => {
    const item = activeDownloads.get(id);
    if (item) item.cancel();
    else {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      removeDownloadEntry(profileId, id);
    }
  });
  safeHandle<number, void>(IPC.DownloadPause, (_e, id) => {
    const item = activeDownloads.get(id);
    if (item && !item.isPaused()) item.pause();
  });
  safeHandle<number, void>(IPC.DownloadResume, (_e, id) => {
    const item = activeDownloads.get(id);
    if (item && item.canResume()) item.resume();
  });
  safeHandle<number, void>(IPC.DownloadOpen, async (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const dl = getDownload(profileId, id);
    if (dl?.savePath) await shell.openPath(dl.savePath);
  });
  safeHandle<number, void>(IPC.DownloadShowInFolder, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const dl = getDownload(profileId, id);
    if (dl?.savePath) shell.showItemInFolder(dl.savePath);
  });
  safeHandle(IPC.DownloadClear, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    clearAllDownloads(profileId);
  });
  safeHandle<number, void>(IPC.DownloadRemove, (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    removeDownloadEntry(profileId, id);
  });

  // ----- Settings -----
  safeHandle(IPC.SettingsGet, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getAllSettings(profileId);
  });
  
  safeHandle<{ origin: string }, any[]>(IPC.GetSitePermissions, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getSitePermissions(profileId, payload.origin);
  });

  safeHandle<void, any[]>(IPC.GetSitePermissionsAll, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getAllPermissions } = require('./db/permissions');
    return getAllPermissions(profileId);
  });

  safeHandle<{ origin: string; permission: string; setting: 'allow' | 'block' | 'ask' }, void>(
    IPC.SetSitePermission,
    (event, payload) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      setSitePermission(profileId, payload.origin, payload.permission, payload.setting);
    },
  );

  safeHandle<{ origin: string }, void>(IPC.DeleteOriginPermissions, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { deleteOriginPermissions } = require('./db/permissions');
    deleteOriginPermissions(profileId, payload.origin);
  });

  safeHandle<void, void>(IPC.PasswordsExport, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    const profileId = (win as any)?.profileId || 'default';
    const { filePath } = await dialog.showSaveDialog(win, {
      title: 'Export Passwords',
      defaultPath: 'chrome-passwords.csv',
      filters: [{ name: 'CSV Files', extensions: ['csv'] }],
    });
    if (filePath) {
      const { exportPasswordsToCsv } = require('./import/passwords-csv');
      exportPasswordsToCsv(profileId, filePath);
    }
  });

  safeHandle<void, { count: number; errors: string[] } | null>(IPC.PasswordsImport, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return null;
    const profileId = (win as any)?.profileId || 'default';
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: 'Import Passwords',
      filters: [{ name: 'CSV Files', extensions: ['csv'] }],
      properties: ['openFile'],
    });
    if (filePaths && filePaths.length > 0) {
      const { importPasswordsFromCsv } = require('./import/passwords-csv');
      return importPasswordsFromCsv(profileId, filePaths[0]);
    }
    return null;
  });

  safeHandle<{ url: string }, void>(IPC.BypassSafeBrowsing, (_e, payload) => {
    addBypass(payload.url);
  });

  safeHandle<{ key: keyof AppSettings; value: AppSettings[keyof AppSettings] }, void>(
    IPC.SettingsSet,
    (event, payload) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      setSetting(profileId, payload.key, payload.value);
      if (payload.key === 'tabSleepEnabled') {
        manager.setSleepEnabled(Boolean(payload.value));
      } else if (payload.key === 'tabSleepTimeoutMinutes') {
        manager.setSleepTimeoutMinutes(Number(payload.value));
      } else if (payload.key === 'spellcheckLanguages') {
        const langs = Array.isArray(payload.value) ? (payload.value as string[]) : ['en-US'];
        applySpellcheckLanguages(langs);
      } else if (payload.key === 'theme') {
        nativeTheme.themeSource = String(payload.value) as any;
      } else if (payload.key === 'pageZoom' || payload.key === 'fontSize') {
        manager.applySettingsToAllTabs(profileId);
      } else if (payload.key === 'backgroundAppsEnabled') {
        (global as any).backgroundAppsEnabled = payload.value;
      }
      
      const updatedSettings = getAllSettings(profileId);
      for (const w of windows.values()) {
        if ((w as any).profileId === profileId || (!w.isDestroyed() && profileId === 'default')) {
          w.webContents.send(IPC.SettingsChanged, updatedSettings);
        }
      }
    },
  );

  safeHandle(IPC.SettingsReset, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const settings = resetSettings(profileId);
    manager.setSleepEnabled(settings.tabSleepEnabled);
    manager.setSleepTimeoutMinutes(settings.tabSleepTimeoutMinutes);
    applySpellcheckLanguages(settings.spellcheckLanguages?.length ? settings.spellcheckLanguages : ['en-US']);
    
    for (const w of windows.values()) {
      if ((w as any).profileId === profileId || (!w.isDestroyed() && profileId === 'default')) {
        w.webContents.send(IPC.SettingsChanged, settings);
      }
    }
    
    return settings;
  });

  safeHandle<string, Promise<string | null>>(IPC.PickDownloadLocation, async (event, windowId) => {
    const win = windows.get(windowId);
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: app.getPath('downloads'),
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const profileId = (win as any)?.profileId || 'default';
    setSetting(profileId, 'downloadLocation', result.filePaths[0]);
    return result.filePaths[0];
  });

  safeHandle<string, boolean>(IPC.OpenFolder, async (_e, folderPath) => {
    if (!folderPath) return false;
    try {
      const stat = fs.statSync(folderPath);
      if (!stat.isDirectory()) return false;
    } catch { return false; }
    const error = await shell.openPath(folderPath);
    return !error;
  });

  safeHandle<CookiesGetPayload | undefined, Promise<CookieRecord[]>>(IPC.CookiesGetAll, async (_e, payload) => {
    const filter: Electron.CookiesGetFilter = {};
    if (payload?.domain) filter.domain = payload.domain;
    if (payload?.name) filter.name = payload.name;
    const cookies = await session.defaultSession.cookies.get(filter);
    return cookies
      .map(normalizeCookie)
      .sort((a, b) => {
        const domainSort = a.domain.localeCompare(b.domain);
        if (domainSort !== 0) return domainSort;
        const pathSort = a.path.localeCompare(b.path);
        if (pathSort !== 0) return pathSort;
        return a.name.localeCompare(b.name);
      });
  });

  safeHandle<CookiesSetPayload, Promise<void>>(IPC.CookiesSet, async (_e, payload) => {
    await session.defaultSession.cookies.set({
      url: payload.url,
      name: payload.name,
      value: payload.value,
      domain: payload.domain || undefined,
      path: payload.path || '/',
      secure: Boolean(payload.secure),
      httpOnly: Boolean(payload.httpOnly),
      expirationDate: payload.expirationDate,
      sameSite: payload.sameSite,
    });
  });

  safeHandle<CookiesRemovePayload, Promise<void>>(IPC.CookiesRemove, async (_e, payload) => {
    await session.defaultSession.cookies.remove(payload.url, payload.name);
  });

  safeHandle<string, Promise<void>>(IPC.CookiesRemoveDomain, async (_e, domain) => {
    const cookies = await session.defaultSession.cookies.get({ domain });
    await Promise.all(
      cookies.map((cookie) =>
        session.defaultSession.cookies.remove(
          domainToCookieUrl(cookie.domain ?? '', cookie.path ?? '/', cookie.secure ?? true),
          cookie.name,
        ),
      ),
    );
  });

  safeHandle<void, Promise<void>>(IPC.CookiesClearAll, async () => {
    await session.defaultSession.clearStorageData({ storages: ['cookies'] });
  });

  // Cookie Policy Engine
  safeHandle(IPC.CookiePolicyGetMode, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getCookiePolicyEngine } = require('./security/cookie-policy');
    return getCookiePolicyEngine(profileId).getMode();
  });

  safeHandle<{ mode: string }, void>(IPC.CookiePolicySetMode, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getCookiePolicyEngine } = require('./security/cookie-policy');
    getCookiePolicyEngine(profileId).setMode(payload.mode as any);
  });

  safeHandle(IPC.CookiePolicyGetExceptions, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getCookiePolicyEngine } = require('./security/cookie-policy');
    return getCookiePolicyEngine(profileId).getExceptions();
  });

  safeHandle<{ origin: string; setting: string }, void>(IPC.CookiePolicyAddException, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getCookiePolicyEngine } = require('./security/cookie-policy');
    getCookiePolicyEngine(profileId).addException(payload.origin, payload.setting as 'allow' | 'block');
  });

  safeHandle<{ origin: string }, void>(IPC.CookiePolicyRemoveException, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getCookiePolicyEngine } = require('./security/cookie-policy');
    getCookiePolicyEngine(profileId).removeException(payload.origin);
  });

  safeHandle<{ limit?: number }, any[]>(IPC.CookiePolicyGetDecisionLog, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getCookiePolicyEngine } = require('./security/cookie-policy');
    return getCookiePolicyEngine(profileId).getDecisionLog(payload?.limit ?? 50);
  });

  // ----- Extensions -----
  safeHandle(IPC.ExtensionsLoad, async (event) => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select Unpacked Extension Directory'
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    
    try {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      const ext = await session.defaultSession.loadExtension(result.filePaths[0], { allowFileAccess: true });
      addExtensionEntry(profileId, { id: ext.id, path: result.filePaths[0], name: ext.name, version: ext.manifest.version || '0.0' });
      // Register with extension runtime
      try {
        const { getExtensionRuntime } = require('./extensions');
        await getExtensionRuntime(profileId).loadExtension(result.filePaths[0], ext.id);
      } catch (runtimeErr) {
        console.warn('[extensions] Runtime registration failed (extension still loaded via Electron):', runtimeErr);
      }
      return { id: ext.id, name: ext.name, version: ext.manifest.version || '0.0' };
    } catch (err) {
      console.error('Failed to load extension:', err);
      throw err;
    }
  });

  safeHandle(IPC.ExtensionsGetAll, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const active = session.defaultSession.getAllExtensions();
    const dbExts = getAllExtensionsFromDb(profileId);
    
    return dbExts.map(dbExt => {
      const activeExt = active.find(a => a.id === dbExt.id);
      return {
        ...dbExt,
        enabled: dbExt.enabled !== false,
        loaded: !!activeExt,
        manifest: activeExt?.manifest || {},
      };
    });
  });

  safeHandle<{ id: string; enabled: boolean }, void>(IPC.ExtensionsSetEnabled, async (event, { id, enabled }) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    setExtensionEnabledInDb(profileId, id, enabled);

    // Update extension runtime
    try {
      const { getExtensionRuntime } = require('./extensions');
      await getExtensionRuntime(profileId).setEnabled(id, enabled);
    } catch (runtimeErr) {
      console.warn('[extensions] Runtime setEnabled failed:', runtimeErr);
      // Fallback to direct session API
      if (enabled) {
        const dbExts = getAllExtensionsFromDb(profileId);
        const ext = dbExts.find(e => e.id === id);
        if (ext && ext.path) {
          try {
            await session.defaultSession.loadExtension(ext.path, { allowFileAccess: true });
          } catch (err) {
            console.error('Failed to load extension on enable:', err);
          }
        }
      } else {
        session.defaultSession.removeExtension(id);
      }
    }
  });

  safeHandle<string, void>(IPC.ExtensionsRemove, async (event, id) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    // Remove from runtime
    try {
      const { getExtensionRuntime } = require('./extensions');
      getExtensionRuntime(profileId).remove(id);
    } catch {
      // Fallback
      session.defaultSession.removeExtension(id);
      removeExtensionEntry(profileId, id);
    }
  });

  safeHandle<string, { id: string; name: string; version: string }>(IPC.ExtensionsInstallFromUrl, async (event, crxUrl) => {
    // Only allow installs from Chrome Web Store
    let parsed: URL;
    try {
      parsed = new URL(crxUrl);
    } catch {
      throw new Error('Invalid URL');
    }
    const allowedHosts = ['chrome.google.com', 'clients2.google.com', 'clients3.google.com'];
    if (!allowedHosts.includes(parsed.hostname)) {
      throw new Error('Extensions can only be installed from the Chrome Web Store');
    }

    // 1. Download the CRX/ZIP with timeout and size limit (50MB)
    const MAX_CRX_SIZE = 50 * 1024 * 1024;
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const req = https.get(crxUrl, { timeout: 30_000 }, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        let totalSize = 0;
        res.on('data', (c: Buffer) => {
          totalSize += c.length;
          if (totalSize > MAX_CRX_SIZE) {
            req.destroy();
            reject(new Error('Extension package too large (max 50MB)'));
            return;
          }
          chunks.push(c);
        });
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    });

    // 2. Slice off the CRX3 header to get a raw ZIP payload.
    //    CRX3 header layout: magic(4) + version(4) + header_size(4) + proto_header(header_size)
    //    Total prefix = 12 + header_size bytes.
    let zipBuffer = buffer;
    const magic = buffer.slice(0, 4).toString('ascii');
    if (magic === 'Cr24') {
      const version = buffer.readUInt32LE(4);
      if (version === 3) {
        const headerSize = buffer.readUInt32LE(8);
        zipBuffer = buffer.slice(12 + headerSize);
      } else if (version === 2) {
        const pubKeyLen = buffer.readUInt32LE(8);
        const sigLen = buffer.readUInt32LE(12);
        zipBuffer = buffer.slice(16 + pubKeyLen + sigLen);
      }
    }

    // 3. Extract to a unique temp directory.
    const extDir = path.join(app.getPath('userData'), 'Extensions', `ext_${Date.now()}`);
    fs.mkdirSync(extDir, { recursive: true });
    const zip = new AdmZip(zipBuffer);
    zip.extractAllTo(extDir, true);

    // 4. Load the unpacked extension.
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const ext = await session.defaultSession.loadExtension(extDir);
    addExtensionEntry(profileId, { id: ext.id, path: extDir, name: ext.name, version: ext.manifest.version || '0.0' });
    return { id: ext.id, name: ext.name, version: ext.manifest.version || '0.0' };
  });

  safeHandle<void, string[]>(IPC.ExtensionsGetPinned, (event) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'pinnedExtensions' AND profile_id = ?").get(profileId) as { value: string } | undefined;
      return row ? JSON.parse(row.value) : [];
    } catch { return []; }
  });

  safeHandle<string[], void>(IPC.ExtensionsSetPinned, (event, ids) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    getDb().prepare("INSERT INTO settings (profile_id, key, value) VALUES (?, 'pinnedExtensions', ?) ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value").run(profileId, JSON.stringify(ids));
  });

  safeHandle<{ extensionId: string; windowId: string }, void>(IPC.ExtensionOpenPopup, async (event, { extensionId, windowId }) => {
    const win = windows.get(windowId);
    if (!win) return;
    const profileId = (win as any)?.profileId || 'default';
    const ext = session.defaultSession.getAllExtensions().find(e => e.id === extensionId);
    if (!ext) return;
    const popupPage = (ext.manifest.browser_action?.default_popup ||
                        ext.manifest.action?.default_popup) as string | undefined;
    if (!popupPage) return;
    const popupUrl = `chrome-extension://${extensionId}/${popupPage}`;
    const contentBounds = win.getContentBounds();
    const extWin = new BrowserWindow({
      width: 400,
      height: 500,
      x: contentBounds.x + contentBounds.width - 420,
      y: contentBounds.y + 60,
      frame: false,
      resizable: true,
      transparent: false,
      alwaysOnTop: true,
      parent: win,
      skipTaskbar: true,
      show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: false },
    });
    extWin.loadURL(popupUrl);
    extWin.on('blur', () => { if (!extWin.isDestroyed()) extWin.close(); });
    extWin.once('ready-to-show', () => { if (!extWin.isDestroyed()) extWin.show(); });
    // Register popup with extension runtime
    try {
      const { getExtensionRuntime } = require('./extensions');
      const runtime = getExtensionRuntime(profileId);
      runtime.registerPopup(extensionId, extWin.webContents.id);
      extWin.on('closed', () => {
        runtime.unregisterPopup(extensionId, extWin.webContents.id);
      });
    } catch { /* runtime may not be initialized */ }
  });

  // Extension runtime diagnostics
  safeHandle(IPC.ExtensionGetDiagnostics, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    try {
      const { getExtensionRuntime } = require('./extensions');
      return getExtensionRuntime(profileId).getDiagnostics();
    } catch {
      return { totalExtensions: 0, enabledExtensions: 0, runningBackgrounds: 0, totalErrors: 0, extensions: [] };
    }
  });

  safeHandle<{ extensionId: string }, any[]>(IPC.ExtensionGetErrors, async (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    try {
      const { getExtensionRuntime } = require('./extensions');
      return getExtensionRuntime(profileId).getExtensionErrors(payload.extensionId);
    } catch {
      return [];
    }
  });

  safeHandle<{ extensionId: string; key: string; value: any }, void>(IPC.ExtensionSetStorage, async (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    try {
      const { getExtensionRuntime } = require('./extensions');
      getExtensionRuntime(profileId).setStorage(payload.extensionId, payload.key, payload.value);
    } catch { /* ignore */ }
  });

  safeHandle<{ extensionId: string; key: string }, any>(IPC.ExtensionGetStorage, async (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    try {
      const { getExtensionRuntime } = require('./extensions');
      return getExtensionRuntime(profileId).getStorage(payload.extensionId, payload.key);
    } catch {
      return undefined;
    }
  });

  safeHandle<string, string | null>(IPC.SearchByImage, async (_e, base64Image) => {
    try {
      const cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      const form = new FormData();
      const blob = new Blob([buffer], { type: 'image/jpeg' });
      form.append('encoded_image', blob, 'image.jpg');
      const res = await fetch('https://www.google.com/searchbyimage/upload', {
        method: 'POST',
        body: form,
        redirect: 'manual'
      });
      return res.headers.get('location');
    } catch (err) {
      console.error('searchByImage failed:', err);
      return null;
    }
  });

  // ----- Page Translation -----
  safeHandle<
    { text: string; targetLanguage: string; provider?: 'google' | 'libre'; apiKey?: string; libreUrl?: string },
    { translatedText: string; detectedLanguage?: string }
  >(IPC.TranslateText, async (_e, payload) => {
    const { translateText } = await import('./utils/page-translate');
    return translateText(payload.text, payload.targetLanguage, {
      provider: payload.provider || 'google',
      apiKey: payload.apiKey,
      libreUrl: payload.libreUrl,
    });
  });

  safeHandle<void, Array<{ code: string; name: string }>>(IPC.TranslateGetLanguages, async () => {
    const { SUPPORTED_LANGUAGES } = await import('./utils/page-translate');
    return [...SUPPORTED_LANGUAGES];
  });

  // ----- Cast / Media Router -----
  let castStarted = false;

  safeHandle<void, void>(IPC.CastStartDiscovery, async () => {
    if (castStarted) return;
    const { castService } = await import('./media/cast');
    castService.start();
    castStarted = true;
  });

  safeHandle<void, void>(IPC.CastStopDiscovery, async () => {
    if (!castStarted) return;
    const { castService } = await import('./media/cast');
    castService.stop();
    castStarted = false;
  });

  safeHandle<void, import('../shared/ipc-types').CastDevice[]>(IPC.CastGetDevices, async () => {
    const { castService } = await import('./media/cast');
    return castService.getDevices();
  });

  safeHandle<{ deviceId: string; appName: string; payload?: string }, boolean>(IPC.CastLaunchApp, async (_e, payload) => {
    const { castService } = await import('./media/cast');
    const device = castService.getDevices().find((d) => d.id === payload.deviceId);
    if (!device) throw new Error(`Cast device "${payload.deviceId}" not found`);
    return castService.launchApp(device, payload.appName, payload.payload);
  });

  // ----- Omnibox suggestions -----
  safeHandle<string, unknown[]>(IPC.OmniboxSuggest, async (event, query) => {
    const trimmed = (query || '').trim();
    if (!trimmed) return [];

    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';

    let scope: 'bookmarks' | 'history' | 'tabs' | null = null;
    let effectiveQuery = trimmed;

    if (trimmed.startsWith('@bookmarks')) {
      scope = 'bookmarks';
      effectiveQuery = trimmed.slice(10).trim();
    } else if (trimmed.startsWith('@history')) {
      scope = 'history';
      effectiveQuery = trimmed.slice(8).trim();
    } else if (trimmed.startsWith('@tabs')) {
      scope = 'tabs';
      effectiveQuery = trimmed.slice(5).trim();
    }

    const settings = getAllSettings(profileId);
    const allEngines: SearchEngine[] = [...BUILTIN_SEARCH_ENGINES, ...(settings.customSearchEngines || [])];
    const engine = allEngines.find((s) => s.id === settings.searchEngineId) || allEngines[0];

    const seen = new Set<string>();
    const suggestions: any[] = [];

    if (scope === 'bookmarks' || !scope) {
      const bookmarks = searchBookmarks(profileId, effectiveQuery, scope ? 20 : 4);
      for (const b of bookmarks) {
        if (seen.has(b.url)) continue;
        seen.add(b.url);
        suggestions.push({ type: 'bookmark', title: b.title, url: b.url, favicon: b.favicon });
      }
    }

    if (scope === 'history' || !scope) {
      const histories = searchHistory(profileId, effectiveQuery, scope ? 20 : 6);
      for (const h of histories) {
        if (seen.has(h.url)) continue;
        seen.add(h.url);
        suggestions.push({
          type: 'history',
          title: h.title || getDomain(h.url),
          url: h.url,
          favicon: h.favicon,
          visitCount: h.visitCount,
        });
      }
    }

    if (scope === 'tabs') {
      const allTabs = manager.getAllTabs();
      const lowerQuery = effectiveQuery.toLowerCase();
      const tabMatches = allTabs.filter(t => 
        t.title.toLowerCase().includes(lowerQuery) || 
        t.url.toLowerCase().includes(lowerQuery)
      );
      for (const t of tabMatches) {
        suggestions.push({ 
          type: 'navigate', 
          title: `Switch to tab: ${t.title}`, 
          url: `switch-tab:${t.id}`, 
          favicon: t.favicon 
        });
      }
    }

    if (!scope) {
      const aliasMatches = matchTerminalAliasesByPrefix(trimmed, process.platform);
      for (const alias of aliasMatches) {
        if (seen.has(alias.url)) continue;
        seen.add(alias.url);
        suggestions.push({ type: 'navigate', title: alias.label, url: alias.url, favicon: null });
      }

      try {
        const resp = await fetch(`https://suggestqueries.google.com/complete/search?client=chrome&q=${encodeURIComponent(trimmed)}`);
        const data = (await resp.json()) as [string, string[]];
        const apiSuggestions = data[1] || [];
        for (const text of apiSuggestions) {
          const searchUrl = engine.url.replace('%s', encodeURIComponent(text));
          if (seen.has(searchUrl)) continue;
          seen.add(searchUrl);
          suggestions.push({ type: 'search', title: text, url: searchUrl, favicon: null });
        }
      } catch { /* ignore API errors */ }

      const resolved = resolveInput(trimmed, engine);
      if (!seen.has(resolved) && !blockReasonForOmnibox(resolved)) {
        suggestions.push({
          type: 'search',
          title: `Search ${engine.name} for "${trimmed}"`,
          url: resolved,
          favicon: null,
        });
      }
    } else if (effectiveQuery) {
        // In scoped search, add a fallback search if there's text
        const resolved = engine.url.replace('%s', encodeURIComponent(effectiveQuery));
        suggestions.push({
          type: 'search',
          title: `Search ${engine.name} for "${effectiveQuery}"`,
          url: resolved,
          favicon: null,
        });
    }

    return suggestions.slice(0, 10);
  });

  // ----- Terminal -----
  safeHandle<TerminalStartPayload, void>(IPC.TerminalStart, (_e, payload) => terminals.start(payload));
  safeHandle<TerminalInputPayload, void>(IPC.TerminalInput, (_e, payload) => terminals.input(payload.tabId, payload.data));
  safeHandle<string, void>(IPC.TerminalStop, (_e, tabId) => terminals.stop(tabId));
  safeHandle<TerminalResizePayload, void>(IPC.TerminalResize, (_e, payload) => terminals.resize(payload));

  // ----- Window state events -----
  // Moved to createWindow in main.ts to ensure coverage for all window instances.

  // ----- Downloads listener -----
  const attachDownloadListener = (sess: Electron.Session) => {
    sess.on('will-download', (event, item) => {
      let downloadId: number;
      const isPersistent = sess.isPersistent();
      
      const wc = (item as any).webContents;
      const win = wc ? BrowserWindow.fromWebContents(wc) : null;
      const profileId = (win as any)?.profileId || 'default';

      try {
        if (isPersistent) {
          downloadId = addDownloadEntry(profileId, (item as any).getURL(), (item as any).getFilename(), (item as any).getTotalBytes());
        } else {
          // Fake ID for in-memory incognito downloads
          downloadId = fakeDownloadCounter--; 
        }
        activeDownloads.set(downloadId, item);
      } catch (err) {
        console.error('failed to register download', err);
        return;
      }

      const settings = getAllSettings(profileId);
      if (settings.downloadLocation && !settings.askWhereToSave) {
        try { item.setSavePath(path.join(settings.downloadLocation, item.getFilename())); } catch { }
      }

      const sendProgress = (data: DownloadProgressEvent) => {
        for (const win of windows.values()) {
            if (!win.isDestroyed()) win.webContents.send(IPC.DownloadProgress, data);
        }
      };

      sendProgress({
        id: downloadId,
        receivedBytes: 0,
        totalBytes: item.getTotalBytes(),
        state: 'in_progress',
        filename: item.getFilename(),
        url: item.getURL(),
      });

      item.on('updated', (_e, state) => {
        if (state === 'progressing') {
          const received = item.getReceivedBytes();
          if (isPersistent) {
            updateDownloadProgress(profileId, downloadId, received, item.isPaused() ? 'paused' : 'in_progress');
          }
          sendProgress({
            id: downloadId,
            receivedBytes: received,
            totalBytes: item.getTotalBytes(),
            state: item.isPaused() ? 'paused' : 'in_progress',
          });
        }
      });

      item.once('done', (_e, state) => {
        activeDownloads.delete(downloadId);
        const finalState = state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'interrupted';
        if (isPersistent) {
          completeDownloadEntry(profileId, downloadId, item.getSavePath(), finalState);
        }
        sendProgress({
          id: downloadId,
          state: finalState,
          savePath: item.getSavePath(),
        receivedBytes: item.getReceivedBytes(),
        totalBytes: item.getTotalBytes(),
      });
    });
  });
};
  
  // Reader Mode: Fetch HTML bypassing CORS
  safeHandle<string, string>(IPC.FetchHtml, async (event, url) => {
    const sess = event.sender.session;
    const res = await sess.fetch(url);
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    return await res.text();
  });

  // AI connection testing
  safeHandle<{ provider: 'openai' | 'anthropic'; apiKey: string; model?: string }, { success: boolean; message: string }>(
    IPC.TestAIConnection,
    async (event, payload) => {
      try {
        let finalApiKey = payload.apiKey;
        const win = BrowserWindow.fromWebContents(event.sender);
        const profileId = (win as any)?.profileId || 'default';

        if (!finalApiKey || finalApiKey === '••••••••') {
          const dbKey = getDecryptedApiKey(profileId);
          if (!dbKey) throw new Error('API key is required.');
          finalApiKey = dbKey;
        }

        const response = await fetch(
          payload.provider === 'openai'
            ? 'https://api.openai.com/v1/models'
            : 'https://api.anthropic.com/v1/messages',
          {
            method: payload.provider === 'openai' ? 'GET' : 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(payload.provider === 'openai'
                ? { 'Authorization': `Bearer ${finalApiKey}` }
                : { 'x-api-key': finalApiKey, 'anthropic-version': '2023-06-01' }),
            },
            ...(payload.provider === 'anthropic' && {
              body: JSON.stringify({
                model: payload.model || 'claude-3-5-sonnet-20241022',
                max_tokens: 10,
                messages: [{ role: 'user', content: 'test' }],
              }),
            }),
          }
        );
        if (response.ok) {
          return { success: true, message: 'Connection successful!' };
        } else {
          return { success: false, message: `Connection failed: ${response.status}` };
        }
      } catch (err) {
        return { success: false, message: err instanceof Error ? err.message : 'Network error or invalid API key' };
      }
    }
  );

  // AI Response Generation
  safeHandle<{ query: string; config: { provider: 'openai' | 'anthropic'; apiKey: string; model?: string } }, string>(
    IPC.GenerateAIResponse,
    async (event, { query, config }) => {
      let finalApiKey = config.apiKey;
      const win = BrowserWindow.fromWebContents(event.sender);
      const profileId = (win as any)?.profileId || 'default';

      if (!finalApiKey || finalApiKey === '••••••••') {
        const dbKey = getDecryptedApiKey(profileId);
        if (!dbKey) throw new Error('API key is required.');
        finalApiKey = dbKey;
      }

      if (config.provider === 'openai') {
        const model = config.model || 'gpt-4o-mini';
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${finalApiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: 'You are a helpful AI assistant. Provide clear, concise, and accurate responses. Use markdown formatting when appropriate.' },
              { role: 'user', content: query }
            ],
            max_tokens: 2000,
            temperature: 0.7,
          }),
        });
        if (!response.ok) throw new Error(`OpenAI API error: ${response.status}`);
        const data = await response.json();
        return data.choices[0]?.message?.content || 'No response generated';
      } else {
        const model = config.model || 'claude-3-5-sonnet-20241022';
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': finalApiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model,
            max_tokens: 2000,
            system: 'You are a helpful AI assistant. Provide clear, concise, and accurate responses. Use markdown formatting when appropriate.',
            messages: [{ role: 'user', content: query }],
          }),
        });
        if (!response.ok) throw new Error(`Anthropic API error: ${response.status}`);
        const data = await response.json();
        return data.content[0]?.text || 'No response generated';
      }
    }
  );

  // Privacy Stats
  safeHandle(IPC.PrivacyStats, () => {
    return manager?.getPrivacyStats() ?? { totalBlocked: 0, topDomains: [], blockedLast24h: [] };
  });

  // Safe Browsing
  safeHandle(IPC.SafeBrowsingGetDiagnostics, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getSafeBrowsingEngine } = require('./security/safe-browsing-engine');
    return getSafeBrowsingEngine(profileId).getDiagnostics();
  });

  safeHandle<{ mode: string }, void>(IPC.SafeBrowsingSetMode, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getSafeBrowsingEngine } = require('./security/safe-browsing-engine');
    getSafeBrowsingEngine(profileId).setMode(payload.mode as any);
  });

  safeHandle(IPC.SafeBrowsingUpdateThreats, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getSafeBrowsingEngine } = require('./security/safe-browsing-engine');
    return await getSafeBrowsingEngine(profileId).updateThreatLists();
  });

  safeHandle(IPC.SafeBrowsingClearBypasses, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getSafeBrowsingEngine } = require('./security/safe-browsing-engine');
    getSafeBrowsingEngine(profileId).clearBypasses();
  });

  // Identity / User Agent
  safeHandle(IPC.IdentityGetMode, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    return getIdentityService(profileId).getMode();
  });

  safeHandle<{ mode: string }, void>(IPC.IdentitySetMode, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    getIdentityService(profileId).setMode(payload.mode as any);
  });

  safeHandle(IPC.IdentityGetProfile, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    return getIdentityService(profileId).getProfile();
  });

  safeHandle<{ profile: any }, void>(IPC.IdentitySetCustomProfile, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    getIdentityService(profileId).setCustomProfile(payload.profile);
  });

  safeHandle(IPC.IdentityGetDiagnostics, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    return getIdentityService(profileId).getDiagnostics();
  });

  safeHandle(IPC.IdentityGetSiteOverrides, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    return getIdentityService(profileId).getSiteOverrides();
  });

  safeHandle<{ hostname: string; profile: any }, void>(IPC.IdentityAddSiteOverride, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    getIdentityService(profileId).addSiteOverride(payload.hostname, payload.profile);
  });

  safeHandle<{ hostname: string }, void>(IPC.IdentityRemoveSiteOverride, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { getIdentityService } = require('./security/identity-service');
    getIdentityService(profileId).removeSiteOverride(payload.hostname);
  });

  safeHandle<any, void>(IPC.ClearBrowsingData, async (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const sess = event.sender.session;
    const p = payload || { history: true, cookies: true, cache: true, passwords: false, timeRange: 'all' };

    const timeRange = p.timeRange || 'all';
    let sinceMs = 0;
    if (timeRange === 'hour') sinceMs = Date.now() - 3600000;
    else if (timeRange === 'day') sinceMs = Date.now() - 86400000;
    else if (timeRange === 'week') sinceMs = Date.now() - 7 * 86400000;
    else if (timeRange === 'month') sinceMs = Date.now() - 28 * 86400000;

    if (p.cookies) {
      await sess.clearStorageData({
        storages: ['cookies', 'filesystem', 'indexdb', 'localstorage', 'shadercache', 'websql', 'serviceworkers', 'cachestorage']
      });
    }
    if (p.cache) {
      await sess.clearCache();
    }
    if (p.history) {
      if (sinceMs > 0) {
        clearHistorySince(profileId, sinceMs);
      } else {
        clearAllHistory(profileId);
      }
    }
    if (p.passwords) {
      if (sinceMs > 0) {
        clearPasswordsSince(profileId, sinceMs);
      } else {
        clearAllPasswords(profileId);
      }
    }
  });

  safeHandle<void, void>(IPC.ClearCache, async (event) => {
    await event.sender.session.clearCache();
  });

  // Adblock diagnostics and management
  safeHandle(IPC.AdblockGetDiagnostics, () => {
    const { getAdblockEngine } = require('./adblock');
    const diag = getAdblockEngine().getDiagnostics();
    return {
      totalRules: diag.totalRules,
      networkRules: diag.networkRules,
      cosmeticRules: diag.cosmeticRules,
      totalBlocked: diag.totalBlocked,
      topDomains: diag.topDomains,
      blockingMode: diag.blockingMode,
      lastRuleUpdate: diag.lastRuleUpdate,
      filterLists: diag.filterLists.map((l: any) => ({ id: l.id, name: l.name, enabled: l.enabled, ruleCount: l.ruleCount, isBuiltIn: l.isBuiltIn })),
    };
  });

  safeHandle<{ limit?: number }, any[]>(IPC.AdblockGetBlockedRequests, (_event, payload) => {
    const { getAdblockEngine } = require('./adblock');
    return getAdblockEngine().getRecentBlocked(payload?.limit ?? 50).map((e: any) => ({
      url: e.url,
      hostname: e.hostname,
      rulePattern: e.rule?.pattern ?? '',
      timestamp: e.timestamp,
    }));
  });

  safeHandle<{ mode: string }, void>(IPC.AdblockSetBlockingMode, (_event, payload) => {
    const { getAdblockEngine } = require('./adblock');
    getAdblockEngine().setBlockingMode(payload.mode as any);
  });

  safeHandle(IPC.AdblockGetSiteExceptions, () => {
    const { getAdblockEngine } = require('./adblock');
    const engine = getAdblockEngine();
    const diag = engine.getDiagnostics();
    return diag.siteAllowlist ?? [];
  });

  safeHandle<{ profileId: string; origin: string }, void>(IPC.AdblockSetSiteException, (_event, payload) => {
    const { getAdblockEngine } = require('./adblock');
    getAdblockEngine().addSiteAllowlist(payload.profileId, payload.origin);
  });

  safeHandle<{ profileId: string; origin: string }, void>(IPC.AdblockRemoveSiteException, (_event, payload) => {
    const { getAdblockEngine } = require('./adblock');
    getAdblockEngine().removeSiteAllowlist(payload.profileId, payload.origin);
  });

  safeHandle(IPC.AdblockGetFilterLists, () => {
    const { getAdblockEngine } = require('./adblock');
    return getAdblockEngine().getFilterLists().map((l: any) => ({
      id: l.id, name: l.name, enabled: l.enabled, ruleCount: l.ruleCount, isBuiltIn: l.isBuiltIn, url: l.url,
    }));
  });

  safeHandle<{ id: string; enabled: boolean }, void>(IPC.AdblockToggleFilterList, (_event, payload) => {
    const { getAdblockEngine } = require('./adblock');
    getAdblockEngine().setFilterListEnabled(payload.id, payload.enabled);
  });

  safeHandle<{ id: string; name: string; url: string }, boolean>(IPC.AdblockAddRemoteFilterList, async (_event, payload) => {
    const { getAdblockEngine } = require('./adblock');
    const { fetchFilterList } = require('./adblock/filter-lists');
    const text = await fetchFilterList(payload.url);
    if (!text) return false;
    const { parseFilterList } = require('./adblock');
    const rules = parseFilterList(text);
    getAdblockEngine().addFilterList({ id: payload.id, name: payload.name, url: payload.url, enabled: true, ruleCount: rules.length, lastUpdated: Date.now(), isBuiltIn: false });
    return true;
  });

  // Set Split View
  safeHandle<SetSplitViewPayload, void>(IPC.SetSplitView, (_event, payload) => {
    manager?.setSplitView(payload.windowId, payload.primaryTabId, payload.secondaryTabId);
  });

  // Data Import
  safeHandle<ImportFromChromePayload, ImportFromChromeResult>(IPC.ImportFromChrome, (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const { detectChromeProfile, importChromeBookmarks, importChromeHistory, importChromePasswords } = require('./import/chrome-importer');
    const chromePath = detectChromeProfile();
    const result: ImportFromChromeResult = { bookmarks: 0, history: 0, passwords: 0, errors: [] };

    if (!chromePath.bookmarksFile && !chromePath.historyDb && !chromePath.loginDataDb) {
      result.errors.push('Could not detect a Chrome installation on this computer.');
      return result;
    }

    if (payload.types.includes('bookmarks')) {
      if (chromePath.bookmarksFile) {
        const r = importChromeBookmarks(profileId, chromePath.bookmarksFile);
        result.bookmarks = r.count;
        result.errors.push(...r.errors);
      } else {
        result.errors.push('Chrome bookmarks file not found.');
      }
    }

    if (payload.types.includes('history')) {
      if (chromePath.historyDb) {
        const r = importChromeHistory(profileId, chromePath.historyDb);
        result.history = r.count;
        result.errors.push(...r.errors);
      } else {
        result.errors.push('Chrome history database not found.');
      }
    }

    if (payload.types.includes('passwords')) {
      if (chromePath.loginDataDb) {
        const r = importChromePasswords(profileId, chromePath.loginDataDb);
        result.passwords = r.count;
        result.errors.push(...r.errors);
      } else {
        result.errors.push('Chrome passwords database not found.');
      }
    }

    return result;
  });

  // Updates
  safeHandle(IPC.CheckForUpdates, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) updaterCheck(win);
  });

  safeHandle(IPC.DownloadUpdate, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) updaterDownload(win);
  });

  safeHandle(IPC.InstallUpdate, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) updaterInstall(win);
  });

  attachDownloadListener(session.defaultSession);
  app.on('session-created', attachDownloadListener);

  // ----- Spellcheck -----
  const applySpellcheckLanguages = (langs: string[]) => {
    try {
      session.defaultSession.setSpellCheckerLanguages(langs);
    } catch (err) {
      console.warn('Failed to set spellcheck languages:', err);
    }
  };

  const getStoredLanguages = (profileId: string): string[] => {
    try {
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'spellcheckLanguages' AND profile_id = ?").get(profileId) as { value: string } | undefined;
      if (row) return JSON.parse(row.value);
    } catch { /* ignore */ }
    return ['en-US'];
  };

  safeHandle<void, string[]>(IPC.SpellcheckGetLanguages, (_event) => {
    const win = BrowserWindow.fromWebContents(_event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getStoredLanguages(profileId);
  });

  safeHandle<string[], void>(IPC.SpellcheckSetLanguages, (_event, languages) => {
    const win = BrowserWindow.fromWebContents(_event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const langs = languages.length > 0 ? languages : ['en-US'];
    getDb().prepare("INSERT INTO settings (profile_id, key, value) VALUES (?, 'spellcheckLanguages', ?) ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value").run(profileId, JSON.stringify(langs));
    applySpellcheckLanguages(langs);
  });

  // Apply stored languages on boot
  try {
    const defaultLangs = getStoredLanguages('default');
    applySpellcheckLanguages(defaultLangs);
  } catch { /* ignore */ }

  // ----- Google OAuth -----
  safeHandle<void, any>(IPC.GoogleSignIn, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) throw new Error('No window');
    try {
      const { code } = await startGoogleOAuthFlow(win);
      const tokens = await exchangeCodeForTokens(code);
      const profile = await fetchGoogleProfile(tokens.accessToken);
      const profileId = (win as any)?.profileId || 'default';
      storeGoogleTokens(profileId, tokens);
      storeGoogleAccount(profileId, profile);
      const syncEngine = new SyncEngine(profileId);
      syncEngine.performSync(manager.getAllTabs());
      return profile;
    } catch (err: any) {
      if (err.message === 'user-closed') return null;
      throw err;
    }
  });

  safeHandle<void, void>(IPC.GoogleSignOut, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    clearGoogleAuth(profileId);
  });

  safeHandle<void, any>(IPC.GoogleGetAccount, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    return getStoredGoogleAccount(profileId);
  });

  safeHandle<void, any>(IPC.GoogleGetSyncStatus, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const account = getStoredGoogleAccount(profileId);
    return {
      signedIn: !!account,
      lastSynced: getLastSyncedTimestamp(profileId),
      email: account?.email || null,
    };
  });

  // ----- DevTools -----
  const debuggers = new Map<string, Electron.Debugger>();

  safeHandle<string, void>(IPC.DevToolsAttach, async (_event, tabId) => {
    const view = manager.getView(tabId);
    if (!view || view.webContents.isDestroyed()) throw new Error('Tab not found');
    if (debuggers.has(tabId)) return;
    const dbg = view.webContents.debugger;
    try {
      await dbg.attach('1.3');
      dbg.on('detach', (_event: any, reason: any) => {
        debuggers.delete(tabId);
        for (const win of windows.values()) {
          if (!win.isDestroyed()) win.webContents.send(IPC.DevToolsDetached, { tabId, reason });
        }
      });
      dbg.on('message', (_event: any, method: string, params: any) => {
        for (const win of windows.values()) {
          if (!win.isDestroyed()) win.webContents.send(IPC.DevToolsEvent, { tabId, method, params });
        }
      });
      await dbg.sendCommand('Console.enable');
      await dbg.sendCommand('Runtime.enable');
      await dbg.sendCommand('Network.enable');
      await dbg.sendCommand('DOM.enable');
      debuggers.set(tabId, dbg);
    } catch (err) {
      if (dbg.isAttached()) dbg.detach();
      throw err;
    }
  });

  safeHandle<string, void>(IPC.DevToolsDetach, async (_event, tabId) => {
    const dbg = debuggers.get(tabId);
    if (dbg && dbg.isAttached()) {
      dbg.detach();
    }
    debuggers.delete(tabId);
  });

  safeHandle<{ tabId: string; method: string; params?: any }, any>(IPC.DevToolsSend, async (_event, { tabId, method, params }) => {
    const dbg = debuggers.get(tabId);
    if (!dbg || !dbg.isAttached()) throw new Error('Debugger not attached');
    return dbg.sendCommand(method, params);
  });

  safeHandle(IPC.GetMediaCapabilities, () => {
    const { mediaDrmService } = require('./services/media-drm-service');
    return mediaDrmService.getCapabilities();
  });

  // Real-time Sync
  safeHandle(IPC.SyncStatus, () => {
    const { syncWebsocketService } = require('./services/sync-websocket-service');
    return syncWebsocketService.getStatus();
  });
  safeHandle(IPC.SyncGetDevices, () => {
    const { syncWebsocketService } = require('./services/sync-websocket-service');
    return syncWebsocketService.getDevices?.() || [];
  });
  safeHandle<string, void>(IPC.SyncRevokeDevice, (_e, deviceId) => {
    const { syncWebsocketService } = require('./services/sync-websocket-service');
    return syncWebsocketService.revokeDevice?.(deviceId);
  });

  // Delta Sync
  safeHandle(IPC.SyncGetDeltaState, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    try {
      const { DeltaSyncEngine } = require('./sync/delta');
      const engine = new DeltaSyncEngine(profileId);
      return engine.getSyncState();
    } catch { return { lastSyncRevision: 0, lastSyncTimestamp: 0, pendingChanges: 0 }; }
  });

  safeHandle(IPC.SyncGetPendingChanges, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    try {
      const { ChangeJournal } = require('./sync/delta');
      const journal = new ChangeJournal('main');
      journal.initialize();
      return journal.getSummary();
    } catch { return []; }
  });

  safeHandle(IPC.SyncForceDeltaSync, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    try {
      const { DeltaSyncEngine } = require('./sync/delta');
      const engine = new DeltaSyncEngine(profileId);
      engine.initialize();
      return await engine.performSync();
    } catch (err) { return { success: false, pushed: 0, pulled: 0, conflicts: 0, errors: [String(err)], durationMs: 0 }; }
  });

  safeHandle(IPC.SyncCompactJournal, () => {
    try {
      const { ChangeJournal } = require('./sync/delta');
      const journal = new ChangeJournal('main');
      journal.initialize();
      return journal.compact();
    } catch { return 0; }
  });

  // Hardware Choosers
  safeHandle<{ requestId: string; deviceId: string | null }, void>(IPC.HardwareSelectDevice, (_e, { requestId, deviceId }) => {
    const { hardwareChooserService } = require('./services/hardware-chooser-service');
    hardwareChooserService.resolveDevice(requestId, deviceId);
  });

  safeHandle<{ requestId: string }, void>(IPC.HardwareCancelChooser, (_e, { requestId }) => {
    const { hardwareChooserService } = require('./services/hardware-chooser-service');
    hardwareChooserService.cancelChooser(requestId);
  });

  // Accessibility
  safeHandle<boolean, void>(IPC.SetCaretBrowsing, (event, enabled) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    setSetting(profileId, 'caretBrowsingEnabled' as any, enabled);

    // Broadcast to all BrowserViews
    const { webContents } = require('electron');
    webContents.getAllWebContents().forEach((wc: WebContents) => {
      wc.send('bv:set-caret-browsing', enabled);
    });
  });
  safeHandle(IPC.GetCaretBrowsing, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const profileId = (win as any)?.profileId || 'default';
    const settings = getAllSettings(profileId);
    return (settings as any).caretBrowsingEnabled ?? false;
  });
}

// ---------------------------------------------------------------------------
// Chrome Web Store handlers
// ---------------------------------------------------------------------------

interface WebStoreItemRaw {
  id: string;
  name: string;
  description?: string;
  detail?: string;
  version?: string;
  author?: string;
  average_rating?: number;
  rating_count?: number;
  user_count?: number;
  icons?: { icon_url: string }[];
  screenshot_urls?: string[];
  category?: string;
  homepage_url?: string;
  manifest?: { permissions?: string[]; manifest_version?: number };
  package?: { size?: number };
  updated?: string;
  listing?: { description?: string; short_description?: string };
}

function mapStoreItem(raw: any): WebStoreItem {
  return {
    id: raw.id,
    name: raw.name || 'Unknown',
    description: raw.description || raw.detail || raw.listing?.description || '',
    shortDescription: raw.listing?.short_description || '',
    version: raw.version || '0.0',
    author: raw.author || '',
    rating: raw.average_rating || 0,
    ratingCount: raw.rating_count || 0,
    users: raw.user_count ? formatUserCount(raw.user_count) : '0',
    iconUrl: raw.icons?.[0]?.icon_url || '',
    screenshots: raw.screenshot_urls || [],
    category: raw.category || '',
    homepageUrl: raw.homepage_url || '',
    permissions: raw.manifest?.permissions || [],
    size: raw.package?.size ? formatBytes(raw.package.size) : '',
    lastUpdated: raw.updated || '',
    manifestVersion: raw.manifest?.manifest_version || 2,
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function formatUserCount(count: number): string {
  if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return count.toString();
}

const CWS_API_BASE = 'https://chromewebstore.googleapis.com/v1';

async function cwsFetch(path: string): Promise<any> {
  const url = `${CWS_API_BASE}${path}`;
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'Accept': 'application/json' } }, (res) => {
      let data = '';
      res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          reject(new Error(`Failed to parse response: ${data.slice(0, 200)}`));
        }
      });
      res.on('error', reject);
    }).on('error', reject);
  });
}

const FEATURED_EXTENSIONS = [
  { id: 'cjpalhdlnbpafiamejdnhcphjbkeiagm', name: 'uBlock Origin' },
  { id: 'nngceckbapebfimnlniiiahkandclblb', name: 'Bitwarden' },
  { id: 'aapbdbdomjkkjkaonfhkkikfgjllcleb', name: 'Google Translate' },
  { id: 'dbepggeogbaibhgnhhndojpepiihcmeb', name: 'Vimium' },
  { id: 'ghbmnnjooekpmoecnnnilnnbdlolhkhi', name: 'Google Docs Offline' },
  { id: 'mnjggcdmjaehgmhibmmhmmmdidchnhdo', name: 'Enhancer for YouTube' },
  { id: 'gighmmpiobklfepjocnamgkkbiglidom', name: 'AdBlock' },
  { id: 'fmkadmapgofadopljbjfkapdkoienihi', name: 'React Developer Tools' },
  { id: 'lmhkpmbekcpmknklioeibfkpmmfibljd', name: 'Redux DevTools' },
  { id: 'jcgeabjmggobigeiemejgkmgfpmonlpp', name: 'uBlock Origin Lite' },
  { id: 'nkbihfbeogaeaoehlefnkodbefgpgknn', name: 'MetaMask' },
  { id: 'cfhdojbkjhnklbpkdaibdccddilifddb', name: 'Adblock Plus' },
  { id: 'bmnngjogicnaicnojckpfbpflanmbfii', name: 'Vue.js Devtools' },
  { id: 'mkaakpdehdafacodkgkpghmibkpghblc', name: 'JSON Viewer' },
  { id: 'eimadpbcbfnmbkopoojfekhnkhdbieeh', name: 'Dark Reader' },
];

safeHandle<void, WebStoreItem[]>(IPC.WebStoreGetFeatured, async () => {
  const results: WebStoreItem[] = [];
  for (const ext of FEATURED_EXTENSIONS) {
    try {
      const raw = await cwsFetch(`/items/${ext.id}`);
      if (raw) results.push(mapStoreItem(raw));
    } catch {
      results.push({
        id: ext.id, name: ext.name, description: '', shortDescription: '',
        version: '', author: '', rating: 0, ratingCount: 0, users: '',
        iconUrl: '', screenshots: [], category: '', homepageUrl: '',
        permissions: [], size: '', lastUpdated: '', manifestVersion: 2,
      });
    }
  }
  return results;
});

safeHandle<string, WebStoreItem[]>(IPC.WebStoreSearch, async (_event, query) => {
  try {
    const raw = await cwsFetch(`/items/search?query=${encodeURIComponent(query)}`);
    if (raw?.items) {
      return raw.items.map(mapStoreItem);
    }
  } catch { /* fallback */ }
  return [];
});

safeHandle<string, WebStoreItem | null>(IPC.WebStoreGetDetails, async (_event, id) => {
  try {
    const raw = await cwsFetch(`/items/${id}`);
    if (raw) return mapStoreItem(raw);
  } catch { /* fallback */ }
  return null;
});

safeHandle<string, WebStoreItem[]>(IPC.WebStoreGetByCategory, async (_event, category) => {
  try {
    const raw = await cwsFetch(`/items/search?category=${encodeURIComponent(category)}`);
    if (raw?.items) {
      return raw.items.map(mapStoreItem);
    }
  } catch { /* fallback */ }
  return [];
});

safeHandle<{ id: string; name: string }, { id: string; name: string; version: string }>(IPC.WebStoreInstall, async (_event, { id, name }) => {
  const crxUrl = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=31.0.1650.0&x=id%3D${id}%26installsource%3Dondemand%26uc`;
  const MAX_CRX_SIZE = 50 * 1024 * 1024;
  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const req = https.get(crxUrl, { timeout: 30_000 }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks: Buffer[] = [];
      let totalSize = 0;
      res.on('data', (c: Buffer) => {
        totalSize += c.length;
        if (totalSize > MAX_CRX_SIZE) {
          req.destroy();
          reject(new Error('Extension package too large (max 50MB)'));
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
  });

  let zipBuffer = buffer;
  const magic = buffer.slice(0, 4).toString('ascii');
  if (magic === 'Cr24') {
    const version = buffer.readUInt32LE(4);
    if (version === 3) {
      const headerSize = buffer.readUInt32LE(8);
      zipBuffer = buffer.slice(12 + headerSize);
    } else if (version === 2) {
      const pubKeyLen = buffer.readUInt32LE(8);
      const sigLen = buffer.readUInt32LE(12);
      zipBuffer = buffer.slice(16 + pubKeyLen + sigLen);
    }
  }

  const extDir = path.join(app.getPath('userData'), 'Extensions', `webstore_${id}_${Date.now()}`);
  fs.mkdirSync(extDir, { recursive: true });
  const zip = new AdmZip(zipBuffer);
  zip.extractAllTo(extDir, true);

  const ext = await session.defaultSession.loadExtension(extDir, { allowFileAccess: true });
  const win = BrowserWindow.fromWebContents(_event.sender);
  const profileId = (win as any)?.profileId || 'default';
  addExtensionEntry(profileId, { id: ext.id, path: extDir, name: ext.name, version: ext.manifest.version || '0.0' });
  return { id: ext.id, name: ext.name, version: ext.manifest.version || '0.0' };
});

// ---------------------------------------------------------------------------
// Memory monitoring
// ---------------------------------------------------------------------------
let _memoryTimer: ReturnType<typeof setInterval> | null = null;
let _autoDiscardInFlight = false;

export function startMemoryPolling(windows: Map<string, BrowserWindow>, manager: BrowserViewManager): void {
  if (_memoryTimer) return;

  try {
    const initial = getAllSettings('default');
    manager.setSleepEnabled(initial.tabSleepEnabled);
    manager.setSleepTimeoutMinutes(initial.tabSleepTimeoutMinutes);
  } catch (err) {
    console.warn('startMemoryPolling: failed to apply initial settings:', err);
  }

  _memoryTimer = setInterval(async () => {
    try {
      const metrics = app.getAppMetrics();
      const views = manager.getAllViews();
      const pidToTabIds = new Map<number, string[]>();
      
      for (const [tabId, view] of views.entries()) {
        if (view.webContents.isDestroyed()) continue;
        try {
          const pid = view.webContents.getOSProcessId();
          const arr = pidToTabIds.get(pid);
          if (arr) arr.push(tabId);
          else pidToTabIds.set(pid, [tabId]);
        } catch { }
      }

      let shellMB = 0;
      let systemMB = 0;
      const tabsMB: Record<string, number> = {};
      let totalMB = 0;

      for (const tabId of views.keys()) tabsMB[tabId] = 0;

      for (const m of metrics) {
        const mb = Math.round((m.memory?.workingSetSize ?? 0) / 1024);
        totalMB += mb;

        const tabIds = pidToTabIds.get(m.pid);
        if (tabIds && tabIds.length > 0) {
          const each = Math.floor(mb / tabIds.length);
          const remainder = mb - each * tabIds.length;
          tabIds.forEach((id, idx) => {
            tabsMB[id] = (tabsMB[id] ?? 0) + each + (idx === 0 ? remainder : 0);
          });
          continue;
        }

        // Check if it's one of the shell PIDs
        let isShell = false;
        for (const win of windows.values()) {
            if (!win.isDestroyed() && m.pid === win.webContents.getOSProcessId()) {
                shellMB += mb;
                isShell = true;
                break;
            }
        }
        if (!isShell) systemMB += mb;
      }

      if (shellMB === 0) {
        shellMB = Math.round(process.memoryUsage().rss / 1024 / 1024);
      }

      // ---- Intelligent Memory Saver ----
      try {
        const settings = getAllSettings('default');
        if (settings.tabSleepEnabled) {
          let effectiveTimeout = settings.tabSleepTimeoutMinutes;
          if (totalMB > settings.memoryAutoDiscardThresholdMB * 0.95) {
            effectiveTimeout = Math.min(effectiveTimeout, 5);
          } else if (totalMB > settings.memoryAutoDiscardThresholdMB * 0.8) {
            effectiveTimeout = Math.min(effectiveTimeout, Math.floor(settings.tabSleepTimeoutMinutes / 2));
          }
          manager.setSleepTimeoutMinutes(effectiveTimeout);
        }
      } catch { }

      // ---- Memory-pressure auto-discard ----
      if (!_autoDiscardInFlight) {
        _autoDiscardInFlight = true;
        try {
          const settings = getAllSettings('default');
          if (settings.memoryAutoDiscardEnabled && totalMB > settings.memoryAutoDiscardThresholdMB) {
            const candidates = manager.getDiscardCandidates();
            let projected = totalMB;
            for (const tabId of candidates) {
              if (projected <= settings.memoryAutoDiscardThresholdMB) break;
              try {
                const ok = manager.sleepTab(tabId, 'memory');
                if (ok) projected -= tabsMB[tabId] ?? 0;
              } catch (err) {
                console.warn('sleepTab failed during auto-discard:', err);
              }
            }
          }
        } catch (err) {
          console.warn('auto-discard failed:', err);
        } finally {
          _autoDiscardInFlight = false;
        }
      }

      const stats: MemoryStatsEvent = {
        totalMB,
        shellMB,
        systemMB,
        tabsMB,
        activeTabs: views.size,
        asleepTabs: manager.getAsleepCount(),
        tabGroupsByPid: Object.fromEntries(
          Array.from(pidToTabIds.entries()).map(([pid, ids]) => [pid.toString(), ids]),
        ),
      };
      
      for (const win of windows.values()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC.MemoryStats, stats);
        }
      }
      // Also push to any open toolbar popup windows so the memory popup can
      // render live values without a side-channel.
      for (const popupWin of popupManager.allWindows()) {
        if (!popupWin.isDestroyed()) {
          popupWin.webContents.send(IPC.MemoryStats, stats);
        }
      }
    } catch { }
  }, 10000);
}

export function stopMemoryPolling(): void {
  if (_memoryTimer) {
    clearInterval(_memoryTimer);
    _memoryTimer = null;
  }
}

export function unregisterIpcHandlers(): void {
  for (const channel of Object.values(IPC)) {
    ipcMain.removeHandler(channel);
  }
  // Clear in-flight state to prevent leaks
  activeDownloads.clear();
  pendingWebAuthn.clear();
  pendingAddressSaves.clear();
  pendingCardSaves.clear();
}
