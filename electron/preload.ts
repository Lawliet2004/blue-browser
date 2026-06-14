import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-types';
import type {
  TabCreatePayload,
  NavigatePayload,
  SetZoomPayload,
  FindInPagePayload,
  TabUpdatedEvent,
  NavStateEvent,
  DownloadProgressEvent,
  WindowStateEvent,
  TerminalOutputEvent,
  MemoryStatsEvent,
  TabSleepStateChangedEvent,
  OverlayStatePayload,
  ToggleMemoryPopupPayload,
  ToggleToolbarPopupPayload,
  ToolbarPopupName,
  PasswordsSavePayload,
  PasswordsUpdatePayload,
  PasswordsForUrlPayload,
  PasswordsSearchPayload,
  CookiesGetPayload,
  CookiesSetPayload,
  CookiesRemovePayload,
  MediaActionPayload,
  MediaStateChangedEvent,
} from '../shared/ipc-types';
import type { Bookmark, FindInPageResult, PasswordSavePrompt } from '../shared/tab-types';
import type { AppSettings } from '../shared/settings-types';

const windowId = process.argv.find(arg => arg.startsWith('--window-id='))?.split('=')[1] || 
                 new URLSearchParams(window.location.search).get('windowId') || 
                 '';

const profileId = process.argv.find(arg => arg.startsWith('--profile-id='))?.split('=')[1] || 
                 new URLSearchParams(window.location.search).get('profileId') || 
                 'default';

const isIncognito = process.argv.find(arg => arg.startsWith('--incognito='))?.split('=')[1] === 'true' || 
                    new URLSearchParams(window.location.search).get('incognito') === 'true';

const isPwa = process.argv.find(arg => arg.startsWith('--pwa='))?.split('=')[1] === 'true' || 
              new URLSearchParams(window.location.search).get('pwa') === 'true';

const pwaUrl = process.argv.find(arg => arg.startsWith('--pwa-url='))?.split('=')[1] ||
               new URLSearchParams(window.location.search).get('pwa-url') ||
               new URLSearchParams(window.location.search).get('pwaUrl') ||
               '';

// Wrap the entire FOUC prevention in a try/catch to guarantee preload doesn't fail.
try {
  const themeMode = process.argv.find(arg => arg.startsWith('--theme='))?.split('=')[1] || 'system';
  const isDark = themeMode === 'dark' || (themeMode === 'system' && typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (isDark) {
    const applyDarkClass = () => {
      try {
        const el = (typeof document !== 'undefined' && document) ? document.documentElement : null;
        if (el) el.classList.add('dark');
      } catch {
        // Ignore — document may not be ready yet in some edge cases.
      }
    };
    // Prefer synchronous application if documentElement is already available,
    // but always register a DOMContentLoaded listener as a safe fallback.
    if (typeof window !== 'undefined') {
      if (typeof document !== 'undefined' && document && document.documentElement) {
        applyDarkClass();
      } else {
        window.addEventListener('DOMContentLoaded', applyDarkClass, { once: true });
      }
    }
  }
} catch (err) {
  // Ignore theme application errors to prevent preload initialization failure.
}

const subscribe = <T>(channel: string, cb: (data: T) => void): (() => void) => {
  const listener = (_e: Electron.IpcRendererEvent, data: T) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

const bridge = {
  // Tabs
  createTab: (payload?: Partial<TabCreatePayload>) => ipcRenderer.invoke(IPC.TabCreate, { ...payload, windowId }),
  closeTab: (tabId: string) => ipcRenderer.invoke(IPC.TabClose, tabId),
  switchTab: (tabId: string) => ipcRenderer.invoke(IPC.TabSwitch, { windowId, tabId }),
  sleepTab: (tabId: string) => ipcRenderer.invoke(IPC.TabSleep, tabId),
  wakeTab: (tabId: string) => ipcRenderer.invoke(IPC.TabWake, tabId),
  setTabPinned: (tabId: string, pinned: boolean) =>
    ipcRenderer.invoke(IPC.TabSetPinned, { tabId, pinned }),
  setTabMuted: (tabId: string, muted: boolean) =>
    ipcRenderer.invoke(IPC.TabSetMuted, { tabId, muted }),
  tearOutTab: (tabId: string) => ipcRenderer.invoke(IPC.TabTearOut, { tabId, windowId }),
  getTabsForWindow: () => ipcRenderer.invoke(IPC.GetTabsForWindow, windowId),
  getAllTabs: () => ipcRenderer.invoke(IPC.GetAllTabs),
  // Navigation
  navigate: (payload: NavigatePayload) => ipcRenderer.invoke(IPC.Navigate, { ...payload, windowId }),
  goBack: (tabId: string) => ipcRenderer.invoke(IPC.GoBack, tabId),
  goForward: (tabId: string) => ipcRenderer.invoke(IPC.GoForward, tabId),
  reload: (tabId: string) => ipcRenderer.invoke(IPC.Reload, tabId),
  stop: (tabId: string) => ipcRenderer.invoke(IPC.Stop, tabId),
  hardReload: (tabId: string) => ipcRenderer.invoke(IPC.HardReload, tabId),
  // Zoom + DevTools
  setZoom: (payload: SetZoomPayload) => ipcRenderer.invoke(IPC.SetZoom, { ...payload, windowId }),
  openDevTools: (tabId: string) => ipcRenderer.invoke(IPC.OpenDevTools, tabId),
  // Find
  findInPage: (payload: FindInPagePayload) => ipcRenderer.invoke(IPC.FindInPage, { ...payload, windowId }),
  stopFindInPage: (tabId: string) => ipcRenderer.invoke(IPC.StopFindInPage, tabId),
  // Window
  windowMinimize: () => ipcRenderer.invoke(IPC.WindowMinimize, windowId),
  windowMaximize: () => ipcRenderer.invoke(IPC.WindowMaximize, windowId),
  windowClose: () => ipcRenderer.invoke(IPC.WindowClose, windowId),
  windowIsMaximized: () => ipcRenderer.invoke(IPC.WindowIsMaximized, windowId),
  requestNewWindow: () => ipcRenderer.invoke(IPC.TabCreate, { windowId: '' }), // createTab with no windowId triggers new window in ipc-handlers
  newIncognitoWindow: () => ipcRenderer.invoke(IPC.NewIncognitoWindow),
  setShellHeight: (height: number) => ipcRenderer.invoke(IPC.ShellHeight, { windowId, height }),

  setShellLeftOffset: (offset: number) => ipcRenderer.send(IPC.ShellLeftOffset, { windowId, offset }),
  setOverlayState: (state: OverlayStatePayload) => ipcRenderer.invoke(IPC.SetOverlayState, { windowId, state }),
  // History
  getHistory: (limit?: number) => ipcRenderer.invoke(IPC.HistoryGetAll, limit),
  searchHistory: (q: string) => ipcRenderer.invoke(IPC.HistorySearch, q),
  deleteHistory: (id: number) => ipcRenderer.invoke(IPC.HistoryDelete, id),
  clearHistory: (since?: number) => ipcRenderer.invoke(IPC.HistoryClear, since),
  getMostVisited: () => ipcRenderer.invoke(IPC.HistoryMostVisited),
  // Bookmarks
  getBookmarks: () => ipcRenderer.invoke(IPC.BookmarksGet),
  addBookmark: (b: Bookmark) => ipcRenderer.invoke(IPC.BookmarkAdd, b),
  removeBookmark: (url: string) => ipcRenderer.invoke(IPC.BookmarkRemove, url),
  updateBookmark: (b: Bookmark) => ipcRenderer.invoke(IPC.BookmarkUpdate, b),
  searchBookmarks: (q: string) => ipcRenderer.invoke(IPC.BookmarkSearch, q),
  // Bookmark Folders
  getBookmarkFolders: () => ipcRenderer.invoke(IPC.BookmarkFoldersGet),
  addBookmarkFolder: (name: string) => ipcRenderer.invoke(IPC.BookmarkFolderAdd, name),
  renameBookmarkFolder: (oldName: string, newName: string) =>
    ipcRenderer.invoke(IPC.BookmarkFolderRename, { oldName, newName }),
  deleteBookmarkFolder: (name: string) => ipcRenderer.invoke(IPC.BookmarkFolderDelete, name),
  exportBookmarksHtml: () => ipcRenderer.invoke(IPC.BookmarksExportHtml),
  importBookmarksHtml: () => ipcRenderer.invoke(IPC.BookmarksImportHtml),
  exportBookmarksJson: () => ipcRenderer.invoke(IPC.BookmarksExportJson),
  importBookmarksJson: () => ipcRenderer.invoke(IPC.BookmarksImportJson),
  exportHistoryJson: () => ipcRenderer.invoke(IPC.HistoryExportJson),
  importHistoryJson: () => ipcRenderer.invoke(IPC.HistoryImportJson),
  // Reading List
  getReadingList: () => ipcRenderer.invoke(IPC.ReadingListGet),
  addReadingListItem: (b: { url: string; title: string; favicon?: string | null }) =>
    ipcRenderer.invoke(IPC.ReadingListAdd, b),
  updateReadingListItem: (id: number, status: number) =>
    ipcRenderer.invoke(IPC.ReadingListUpdate, { id, status }),
  removeReadingListItem: (url: string) => ipcRenderer.invoke(IPC.ReadingListRemove, url),
  // Tab Groups
  getTabGroups: () => ipcRenderer.invoke(IPC.TabGroupsGet),
  upsertTabGroup: (g: any) => ipcRenderer.invoke(IPC.TabGroupUpsert, g),
  deleteTabGroup: (id: string) => ipcRenderer.invoke(IPC.TabGroupDelete, id),
  // Session & Profiles
  saveSessionTabs: (tabs: any[]) => ipcRenderer.invoke(IPC.SessionSaveTabs, tabs),
  getSessionTabs: () => ipcRenderer.invoke(IPC.SessionGetTabs),
  switchProfile: (targetProfileId: string) => ipcRenderer.invoke(IPC.ProfileSwitch, targetProfileId),
  deleteProfileData: (profileId: string) => ipcRenderer.invoke(IPC.ProfileDelete, profileId),
  getTabThumbnail: (tabId: string) => ipcRenderer.invoke(IPC.TabGetThumbnail, tabId),
  // Shortcuts
  getShortcuts: () => ipcRenderer.invoke(IPC.ShortcutsGet),
  updateShortcut: (action: string, key: string) =>
    ipcRenderer.invoke(IPC.ShortcutUpdate, { action, key }),
  resetShortcuts: () => ipcRenderer.invoke(IPC.ShortcutsReset),
  // Downloads
  getDownloads: () => ipcRenderer.invoke(IPC.DownloadsGet),
  cancelDownload: (id: number) => ipcRenderer.invoke(IPC.DownloadCancel, id),
  pauseDownload: (id: number) => ipcRenderer.invoke(IPC.DownloadPause, id),
  resumeDownload: (id: number) => ipcRenderer.invoke(IPC.DownloadResume, id),
  openDownload: (id: number) => ipcRenderer.invoke(IPC.DownloadOpen, id),
  showDownloadInFolder: (id: number) => ipcRenderer.invoke(IPC.DownloadShowInFolder, id),
  clearDownloads: () => ipcRenderer.invoke(IPC.DownloadClear),
  removeDownload: (id: number) => ipcRenderer.invoke(IPC.DownloadRemove, id),
  // Settings
  getSettings: () => ipcRenderer.invoke(IPC.SettingsGet),
  setSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
    ipcRenderer.invoke(IPC.SettingsSet, { key, value }),
  resetSettings: () => ipcRenderer.invoke(IPC.SettingsReset),
  onSettingsChanged: (cb: (settings: AppSettings) => void) => subscribe(IPC.SettingsChanged, cb),
  pickDownloadLocation: () => ipcRenderer.invoke(IPC.PickDownloadLocation, windowId),
  openFolder: (folderPath: string) => ipcRenderer.invoke(IPC.OpenFolder, folderPath),
  getCookies: (payload?: CookiesGetPayload) => ipcRenderer.invoke(IPC.CookiesGetAll, payload),
  setCookie: (payload: CookiesSetPayload) => ipcRenderer.invoke(IPC.CookiesSet, payload),
  removeCookie: (payload: CookiesRemovePayload) => ipcRenderer.invoke(IPC.CookiesRemove, payload),
  removeCookiesForDomain: (domain: string) => ipcRenderer.invoke(IPC.CookiesRemoveDomain, domain),
  clearAllCookies: () => ipcRenderer.invoke(IPC.CookiesClearAll),
  // Omnibox
  omniboxSuggest: (q: string) => ipcRenderer.invoke(IPC.OmniboxSuggest, q),
  // Terminal
  startTerminal: (payload: { tabId: string; shell?: 'default' | 'cmd' | 'powershell' | 'bash'; cwd?: string; cols?: number; rows?: number }) =>
    ipcRenderer.invoke(IPC.TerminalStart, { ...payload, windowId }),
  sendTerminalInput: (payload: { tabId: string; data: string }) =>
    ipcRenderer.invoke(IPC.TerminalInput, payload),
  stopTerminal: (tabId: string) => ipcRenderer.invoke(IPC.TerminalStop, tabId),
  resizeTerminal: (payload: { tabId: string; cols: number; rows: number }) =>
    ipcRenderer.invoke(IPC.TerminalResize, payload),
  // Events
  onTabUpdated: (cb: (e: TabUpdatedEvent) => void) => subscribe(IPC.TabUpdated, cb),
  onNavState: (cb: (e: NavStateEvent) => void) => subscribe(IPC.NavState, cb),
  onDownloadProgress: (cb: (e: DownloadProgressEvent) => void) => subscribe(IPC.DownloadProgress, cb),
  onWindowStateChanged: (cb: (e: WindowStateEvent) => void) => subscribe(IPC.WindowStateChanged, cb),
  onFoundInPage: (cb: (e: FindInPageResult & { tabId: string }) => void) => subscribe(IPC.FoundInPage, cb),
  onNewTabRequested: (cb: (url?: string) => void) => subscribe(IPC.NewTabRequested, cb),
  onTerminalOutput: (cb: (e: TerminalOutputEvent) => void) => subscribe(IPC.TerminalOutput, cb),
  onMemoryStats: (cb: (e: MemoryStatsEvent) => void) => subscribe(IPC.MemoryStats, cb),
  onTabSleepStateChanged: (cb: (e: TabSleepStateChangedEvent) => void) =>
    subscribe(IPC.TabSleepStateChanged, cb),
  requestNewTab: (url?: string) => ipcRenderer.invoke(IPC.RequestNewTab, { windowId, url }),
  toggleMemoryPopup: (payload: ToggleMemoryPopupPayload) =>
    ipcRenderer.invoke(IPC.ToggleMemoryPopup, { ...payload, windowId }),
  onMemoryPopupClosed: (cb: () => void) => subscribe(IPC.MemoryPopupClosed, cb),
  toggleToolbarPopup: (payload: ToggleToolbarPopupPayload) =>
    ipcRenderer.invoke(IPC.ToggleToolbarPopup, { ...payload, windowId }),
  onToolbarPopupClosed: (cb: (name: ToolbarPopupName) => void) =>
    subscribe(IPC.ToolbarPopupClosed, cb),
  searchByImage: (base64Data: string) => ipcRenderer.invoke(IPC.SearchByImage, base64Data),
  // Password Manager
  getAllPasswords: () => ipcRenderer.invoke(IPC.PasswordsGetAll),
  getPasswordsForUrl: (payload: PasswordsForUrlPayload) =>
    ipcRenderer.invoke(IPC.PasswordsGetForUrl, payload),
  savePassword: (payload: PasswordsSavePayload) =>
    ipcRenderer.invoke(IPC.PasswordsSave, payload),
  updatePassword: (payload: PasswordsUpdatePayload) =>
    ipcRenderer.invoke(IPC.PasswordsUpdate, payload),
  deletePassword: (id: number) =>
    ipcRenderer.invoke(IPC.PasswordsDelete, id),
  searchPasswords: (payload: PasswordsSearchPayload) =>
    ipcRenderer.invoke(IPC.PasswordsSearch, payload),
  generatePassword: () => ipcRenderer.invoke(IPC.PasswordsGenerate),
  revealPassword: (id: number) => ipcRenderer.invoke(IPC.PasswordsReveal, id),
  passwordsExport: () => ipcRenderer.invoke(IPC.PasswordsExport),
  passwordsImport: () => ipcRenderer.invoke(IPC.PasswordsImport),
  onPasswordsPromptSave: (cb: (e: PasswordSavePrompt) => void) => subscribe(IPC.PasswordsPromptSave, cb),
  // Media controls
  getMediaCapabilities: () => ipcRenderer.invoke(IPC.GetMediaCapabilities),
  getCurrentMediaState: () => ipcRenderer.invoke(IPC.MediaStateGetCurrent),
  onMediaStateChanged: (cb: (e: MediaStateChangedEvent) => void) =>
    subscribe(IPC.MediaState, cb),
  mediaAction: (payload: MediaActionPayload) =>
    ipcRenderer.invoke(IPC.MediaAction, payload),
  // WebRTC Screen Share
  onScreenShareRequest: (cb: (e: { requestId: string; url: string }) => void) =>
    subscribe(IPC.ScreenShareRequest, cb),
  getDesktopSources: (options: { types: ('window' | 'screen')[] }) =>
    ipcRenderer.invoke(IPC.GetDesktopSources, options),
  replyScreenShare: (requestId: string, sourceId: string | null) =>
    ipcRenderer.invoke(IPC.ScreenShareReply, requestId, sourceId),
  // Extensions
  loadExtension: () => ipcRenderer.invoke(IPC.ExtensionsLoad),
  getExtensions: () => ipcRenderer.invoke(IPC.ExtensionsGetAll),
  removeExtension: (id: string) => ipcRenderer.invoke(IPC.ExtensionsRemove, id),
  setExtensionEnabled: (id: string, enabled: boolean) => ipcRenderer.invoke(IPC.ExtensionsSetEnabled, { id, enabled }),
  installExtensionFromUrl: (url: string) => ipcRenderer.invoke(IPC.ExtensionsInstallFromUrl, url),
  getPinnedExtensions: () => ipcRenderer.invoke(IPC.ExtensionsGetPinned),
  setPinnedExtensions: (ids: string[]) => ipcRenderer.invoke(IPC.ExtensionsSetPinned, ids),
  openExtensionPopup: (extensionId: string) => ipcRenderer.invoke(IPC.ExtensionOpenPopup, { extensionId, windowId }),
  print: (tabId: string) => ipcRenderer.invoke(IPC.Print, tabId),
  restoreClosedTab: () => ipcRenderer.invoke(IPC.RestoreClosedTab, windowId),
  getPageSource: (payload: { tabId: string; url?: string }) => ipcRenderer.invoke(IPC.GetPageSource, payload),

  // Real-time Sync
  getSyncStatus: () => ipcRenderer.invoke(IPC.SyncStatus),
  getSyncDevices: () => ipcRenderer.invoke(IPC.SyncGetDevices),
  revokeSyncDevice: (deviceId: string) => ipcRenderer.invoke(IPC.SyncRevokeDevice, deviceId),

  // Hardware Choosers
  onHardwarePrompt: (cb: (e: any) => void) => subscribe(IPC.HardwarePrompt, cb),
  selectHardwareDevice: (requestId: string, deviceId: string | null) => ipcRenderer.invoke(IPC.HardwareSelectDevice, { requestId, deviceId }),

  // Accessibility
  setCaretBrowsing: (enabled: boolean) => ipcRenderer.invoke(IPC.SetCaretBrowsing, enabled),
  getCaretBrowsing: () => ipcRenderer.invoke(IPC.GetCaretBrowsing),

  // Diagnostics — fire-and-forget renderer error forwarding.
  logRendererError: (payload: { kind: string; message: string; stack?: string }) =>
    ipcRenderer.send(IPC.LogRendererError, payload),

  getSitePermissions: (payload: { origin: string }) =>
    ipcRenderer.invoke(IPC.GetSitePermissions, payload),
  getAllSitePermissions: () =>
    ipcRenderer.invoke(IPC.GetSitePermissionsAll),
  setSitePermission: (payload: { origin: string; permission: string; setting: 'allow' | 'block' | 'ask' }) =>
    ipcRenderer.invoke(IPC.SetSitePermission, payload),
  deleteOriginPermissions: (payload: { origin: string }) =>
    ipcRenderer.invoke(IPC.DeleteOriginPermissions, payload),
  bypassSafeBrowsing: (payload: { url: string }) =>
    ipcRenderer.invoke(IPC.BypassSafeBrowsing, payload),

  // Passkeys & WebAuthn
  getSecurityDiagnostics: () => ipcRenderer.invoke(IPC.GetSecurityDiagnostics),
  authenticateOS: (reason: string) => ipcRenderer.invoke(IPC.AuthenticateOS, reason),
  getPasskeys: () => ipcRenderer.invoke(IPC.PasskeysGetAll),
  deletePasskey: (id: number) => ipcRenderer.invoke(IPC.PasskeysDelete, id),
  onPasskeyPromptSave: (cb: (e: { txId: string; rpId: string; userName: string; userDisplayName: string }) => void) => subscribe(IPC.PasskeysPromptSave, cb),
  onPasskeyPromptSelect: (cb: (e: { txId: string; rpId: string; credentials: any[] }) => void) => subscribe(IPC.PasskeysPromptSelect, cb),
  confirmPasskeySave: (txId: string, confirm: boolean, useNative?: boolean) => ipcRenderer.invoke(IPC.PasskeysSaveConfirm, { windowId, txId, confirm, useNative }),
  confirmPasskeySelect: (txId: string, credentialId: string | null) => ipcRenderer.invoke(IPC.PasskeysSelectConfirm, { windowId, txId, credentialId }),

  // Autofill (Addresses & Payments)
  getAddresses: () => ipcRenderer.invoke(IPC.AutofillGetAddresses),
  saveAddress: (address: any) => ipcRenderer.invoke(IPC.AutofillSaveAddress, address),
  deleteAddress: (id: number) => ipcRenderer.invoke(IPC.AutofillDeleteAddress, id),
  getPaymentMethods: () => ipcRenderer.invoke(IPC.AutofillGetPaymentMethods),
  savePaymentMethod: (payment: any) => ipcRenderer.invoke(IPC.AutofillSavePaymentMethod, payment),
  deletePaymentMethod: (id: number) => ipcRenderer.invoke(IPC.AutofillDeletePaymentMethod, id),
  onAutofillPromptSaveAddress: (cb: (e: any) => void) => subscribe(IPC.AutofillPromptSaveAddress, cb),
  onAutofillPromptSavePayment: (cb: (e: any) => void) => subscribe(IPC.AutofillPromptSavePayment, cb),
  confirmAddressSave: (confirm: boolean) => ipcRenderer.invoke(IPC.AutofillAddressSaveConfirm, { windowId, confirm }),
  confirmPaymentSave: (confirm: boolean) => ipcRenderer.invoke(IPC.AutofillPaymentSaveConfirm, { windowId, confirm }),
  getDecryptedPaymentMethod: (id: number) => ipcRenderer.invoke(IPC.AutofillGetDecryptedPayment, id),
  installPWA: (payload: { url: string; title: string; favicon?: string | null }) => ipcRenderer.invoke(IPC.InstallPWA, payload),
  showPwaInstallPrompt: (payload: { url: string; title: string; favicon?: string | null }) => ipcRenderer.invoke(IPC.ShowPwaInstallPrompt, { ...payload, windowId }),
  onShowPwaInstallPrompt: (cb: (e: { url: string; title: string; favicon: string | null }) => void) => subscribe(IPC.ShowPwaInstallPrompt, cb),

  // Task Manager
  getTaskManagerStats: () => ipcRenderer.invoke(IPC.TaskManagerGetStats),
  taskManagerEndTask: (processId: number) => ipcRenderer.invoke(IPC.TaskManagerEndTask, processId),
  translateText: (payload: { text: string; sourceLang: string; targetLang: string }) =>
    ipcRenderer.invoke(IPC.TranslateText, payload),
  translateGetLanguages: () => ipcRenderer.invoke(IPC.TranslateGetLanguages),
  translatePage: (payload: { tabId: string; targetLang: string }) => 
    ipcRenderer.invoke(IPC.TranslatePage, payload),
  openTaskManager: () => ipcRenderer.invoke(IPC.OpenTaskManager),
  killProcess: (pid: number) => ipcRenderer.invoke(IPC.KillProcess, pid),

  // Cast / Media Router
  castStartDiscovery: () => ipcRenderer.invoke(IPC.CastStartDiscovery),
  castStopDiscovery: () => ipcRenderer.invoke(IPC.CastStopDiscovery),
  castGetDevices: () => ipcRenderer.invoke(IPC.CastGetDevices),
  castLaunchApp: (payload: { deviceId: string; appName: string; payload?: string }) =>
    ipcRenderer.invoke(IPC.CastLaunchApp, payload),

  // Reader Mode & AI Services
  fetchHtml: (url: string) => ipcRenderer.invoke(IPC.FetchHtml, url),
  generateAIResponse: (payload: any) => ipcRenderer.invoke(IPC.GenerateAIResponse, payload),
  testAIConnection: (payload: any) => ipcRenderer.invoke(IPC.TestAIConnection, payload),

  // Privacy Protection
  getPrivacyStats: () => ipcRenderer.invoke(IPC.PrivacyStats),
  clearBrowsingData: (payload?: any) => ipcRenderer.invoke(IPC.ClearBrowsingData, payload),
  clearCache: () => ipcRenderer.invoke(IPC.ClearCache),

  // Split View
  setSplitView: (payload: any) => ipcRenderer.invoke(IPC.SetSplitView, { ...payload, windowId }),

  // Data Import
  importFromChrome: (payload: any) => ipcRenderer.invoke(IPC.ImportFromChrome, payload),

  // Updates
  checkForUpdates: () => ipcRenderer.invoke(IPC.CheckForUpdates),
  downloadUpdate: () => ipcRenderer.invoke(IPC.DownloadUpdate),
  installUpdate: () => ipcRenderer.invoke(IPC.InstallUpdate),
  onUpdateStatusChanged: (cb: (e: any) => void) => subscribe(IPC.UpdateStatusChanged, cb),

  // Google OAuth
  googleSignIn: () => ipcRenderer.invoke(IPC.GoogleSignIn),
  googleSignOut: () => ipcRenderer.invoke(IPC.GoogleSignOut),
  googleGetAccount: () => ipcRenderer.invoke(IPC.GoogleGetAccount),
  googleGetSyncStatus: () => ipcRenderer.invoke(IPC.GoogleGetSyncStatus),

  // Spellcheck
  spellcheckSetLanguages: (languages: string[]) => ipcRenderer.invoke(IPC.SpellcheckSetLanguages, languages),
  spellcheckGetLanguages: () => ipcRenderer.invoke(IPC.SpellcheckGetLanguages),

  // DevTools
  devtoolsAttach: (tabId: string) => ipcRenderer.invoke(IPC.DevToolsAttach, tabId),
  devtoolsDetach: (tabId: string) => ipcRenderer.invoke(IPC.DevToolsDetach, tabId),
  devtoolsSend: (tabId: string, method: string, params?: any) => ipcRenderer.invoke(IPC.DevToolsSend, { tabId, method, params }),
  onDevToolsEvent: (cb: (e: { method: string; params: any }) => void) => subscribe(IPC.DevToolsEvent, cb),
  onDevToolsDetached: (cb: () => void) => subscribe(IPC.DevToolsDetached, cb),

  // Chrome Web Store
  webstoreSearch: (query: string) => ipcRenderer.invoke(IPC.WebStoreSearch, query),
  webstoreGetDetails: (id: string) => ipcRenderer.invoke(IPC.WebStoreGetDetails, id),
  webstoreGetFeatured: () => ipcRenderer.invoke(IPC.WebStoreGetFeatured),
  webstoreGetByCategory: (category: string) => ipcRenderer.invoke(IPC.WebStoreGetByCategory, category),
  webstoreInstall: (id: string, name: string) => ipcRenderer.invoke(IPC.WebStoreInstall, { id, name }),

  // Platform
  platform: process.platform,
  windowId,
  profileId,
  isIncognito,
  isPwa,
  pwaUrl,
};

contextBridge.exposeInMainWorld('bridge', bridge);
