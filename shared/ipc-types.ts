import type { Tab, TabGroup, HistoryEntry, Bookmark, DownloadItem, FindInPageResult, OmniboxSuggestion, ReadingListItem, PasskeyEntry, AddressEntry, PaymentMethodEntry, CertificateInfo, SessionTab } from './tab-types';
import type { PasswordEntry, PasswordSavePrompt, PasswordGeneration } from './tab-types';
import type { AppSettings } from './settings-types';

// ---------------------------------------------------------------------------
// Channel names
// ---------------------------------------------------------------------------
export const IPC = {
  // Tab management
  TabCreate: 'browser:tab-create',
  TabClose: 'browser:tab-close',
  TabSwitch: 'browser:tab-switch',
  TabReorder: 'browser:tab-reorder',
  /** Discard a tab's renderer process to free memory (manual sleep). */
  TabSleep: 'browser:tab-sleep',
  /** Recreate a tab's renderer process and reload the URL (wake). */
  TabWake: 'browser:tab-wake',
  /** Update the manager's record of a tab's pinned state — pinned tabs never auto-sleep. */
  TabSetPinned: 'browser:tab-set-pinned',
  TabSetMuted: 'browser:tab-set-muted',
  TabTearOut: 'browser:tab-tear-out',
  GetTabsForWindow: 'browser:get-tabs-for-window',
  GetAllTabs: 'browser:get-all-tabs',
  // Navigation
  Navigate: 'browser:navigate',
  GoBack: 'browser:go-back',
  GoForward: 'browser:go-forward',
  Reload: 'browser:reload',
  Stop: 'browser:stop',
  HardReload: 'browser:hard-reload',
  // Zoom
  SetZoom: 'browser:set-zoom',
  // DevTools
  OpenDevTools: 'browser:open-devtools',
  // Find in page
  FindInPage: 'browser:find-in-page',
  StopFindInPage: 'browser:stop-find',
  // Window
  WindowMinimize: 'browser:window-minimize',
  WindowMaximize: 'browser:window-maximize',
  WindowClose: 'browser:window-close',
  WindowIsMaximized: 'browser:window-is-maximized',
  NewIncognitoWindow: 'browser:new-incognito-window',
  ShellHeight: 'browser:shell-height',
  ShellLeftOffset: 'browser:shell-left-offset',
  // History
  HistoryGetAll: 'browser:history-get',
  HistorySearch: 'browser:history-search',
  HistoryDelete: 'browser:history-delete',
  HistoryClear: 'browser:history-clear',
  HistoryMostVisited: 'browser:history-most-visited',
  // Bookmarks
  BookmarksGet: 'browser:bookmarks-get',
  BookmarkAdd: 'browser:bookmark-add',
  BookmarkRemove: 'browser:bookmark-remove',
  BookmarkUpdate: 'browser:bookmark-update',
  BookmarkSearch: 'browser:bookmark-search',
  // Bookmark Folders
  BookmarkFoldersGet: 'browser:bookmark-folders-get',
  BookmarkFolderAdd: 'browser:bookmark-folder-add',
  BookmarkFolderRename: 'browser:bookmark-folder-rename',
  BookmarkFolderDelete: 'browser:bookmark-folder-delete',
  BookmarksExportHtml: 'browser:bookmarks-export-html',
  BookmarksImportHtml: 'browser:bookmarks-import-html',
  BookmarksExportJson: 'browser:bookmarks-export-json',
  BookmarksImportJson: 'browser:bookmarks-import-json',
  HistoryExportJson: 'browser:history-export-json',
  HistoryImportJson: 'browser:history-import-json',
  // Reading List
  ReadingListGet: 'rl:get-all',
  ReadingListAdd: 'rl:add',
  ReadingListUpdate: 'rl:update',
  ReadingListRemove: 'rl:remove',
  // Tab Groups
  TabGroupsGet: 'browser:tab-groups-get',
  TabGroupUpsert: 'browser:tab-group-upsert',
  TabGroupDelete: 'browser:tab-group-delete',
  // Session & Profiles
  SessionSaveTabs: 'browser:save-tabs',
  SessionGetTabs: 'browser:get-tabs',
  ProfileSwitch: 'browser:profile-switch',
  ProfileDelete: 'browser:profile-delete',
  // Thumbnails
  TabGetThumbnail: 'browser:tab-get-thumbnail',
  // Shortcuts
  ShortcutsGet: 'browser:shortcuts-get',
  ShortcutUpdate: 'browser:shortcut-update',
  ShortcutsReset: 'browser:shortcuts-reset',
  // Sync
  SyncStart: 'browser:sync-start',
  // Downloads
  DownloadsGet: 'browser:downloads-get',
  DownloadCancel: 'browser:download-cancel',
  DownloadPause: 'browser:download-pause',
  DownloadResume: 'browser:download-resume',
  DownloadOpen: 'browser:download-open',
  DownloadShowInFolder: 'browser:download-show',
  DownloadClear: 'browser:download-clear',
  DownloadRemove: 'browser:download-remove',
  // Settings
  SettingsGet: 'browser:settings-get',
  SettingsSet: 'browser:settings-set',
  SettingsReset: 'browser:settings-reset',
  SettingsChanged: 'browser:settings-changed',
  PickDownloadLocation: 'browser:pick-download-location',
  /** Open a directory in the OS file explorer. */
  OpenFolder: 'browser:open-folder',
  GetSitePermissions: 'browser:get-site-permissions',
  GetSitePermissionsAll: 'browser:get-site-permissions-all',
  SetSitePermission: 'browser:set-site-permission',
  DeleteOriginPermissions: 'browser:delete-origin-permissions',
  PasswordsExport: 'browser:passwords-export',
  PasswordsImport: 'browser:passwords-import',
  CookiesGetAll: 'cookies:get-all',
  CookiesSet: 'cookies:set',
  CookiesRemove: 'cookies:remove',
  CookiesRemoveDomain: 'cookies:remove-domain',
  CookiesClearAll: 'cookies:clear-all',
  // Cookie Policy
  CookiePolicyGetMode: 'cookie-policy:get-mode',
  CookiePolicySetMode: 'cookie-policy:set-mode',
  CookiePolicyGetExceptions: 'cookie-policy:get-exceptions',
  CookiePolicyAddException: 'cookie-policy:add-exception',
  CookiePolicyRemoveException: 'cookie-policy:remove-exception',
  CookiePolicyGetDecisionLog: 'cookie-policy:get-decision-log',
  // Omnibox
  OmniboxSuggest: 'browser:omnibox-suggest',
  TerminalStart: 'browser:terminal-start',
  TerminalInput: 'browser:terminal-input',
  TerminalStop: 'browser:terminal-stop',
  TerminalResize: 'browser:terminal-resize',
  // Events (main → renderer)
  TabUpdated: 'browser:tab-updated',
  NavState: 'browser:nav-state',
  DownloadProgress: 'browser:download-progress',
  WindowStateChanged: 'browser:window-state',
  FoundInPage: 'browser:found-in-page',
  NewTabRequested: 'browser:new-tab-requested',
  RequestNewTab: 'browser:request-new-tab',
  TerminalOutput: 'browser:terminal-output',
  // Memory
  MemoryStats: 'browser:memory-stats',
  /** Tab sleep state changed (asleep ↔ awake). */
  TabSleepStateChanged: 'browser:tab-sleep-state',
  // Popup
  ToggleMemoryPopup: 'browser:toggle-memory-popup',
  MemoryPopupClosed: 'browser:memory-popup-closed',
  /**
   * Generic toolbar popup mechanism: any toolbar dropdown (browser menu, media
   * controls, profile, ...) opens a transparent child window so the
   * BrowserView never has to be clipped to make room for it. The renderer
   * sends ToggleToolbarPopup with the popup name + anchor rect, and listens
   * for ToolbarPopupClosed to flip its visual "open" state back off.
   */
  ToggleToolbarPopup: 'browser:toggle-toolbar-popup',
  ToolbarPopupClosed: 'browser:toolbar-popup-closed',
  // Overlay state
  SetOverlayState: 'browser:set-overlay-state',
  // Page Translation
  TranslateText: 'translate:text',
  TranslateGetLanguages: 'translate:get-languages',
  TranslatePage: 'translate:page',

  // Cast / Media Router
  CastStartDiscovery: 'cast:start-discovery',
  CastStopDiscovery: 'cast:stop-discovery',
  CastGetDevices: 'cast:get-devices',
  CastLaunchApp: 'cast:launch-app',

  // Search by image
  SearchByImage: 'browser:search-by-image',
  // Password Manager
  PasswordsGetAll: 'pw:get-all',
  PasswordsGetForUrl: 'pw:get-for-url',
  PasswordsSave: 'pw:save',
  PasswordsUpdate: 'pw:update',
  PasswordsDelete: 'pw:delete',
  PasswordsSearch: 'pw:search',
  PasswordsGenerate: 'pw:generate',
  PasswordsPromptSave: 'pw:prompt-save',
  PasswordsReveal: 'pw:reveal',
  BypassSafeBrowsing: 'browser:bypass-safe-browsing',
  // Media controls
  MediaState: 'browser:media-state',
  MediaStateGetCurrent: 'browser:media-state-current',
  MediaAction: 'browser:media-action',
  // Task Manager
  TaskManagerGetStats: 'task-manager:get-stats',
  TaskManagerEndTask: 'task-manager:end-task',

  // Extensions
  ExtensionsLoad: 'ext:load',
  ExtensionsGetAll: 'ext:get-all',
  ExtensionsRemove: 'ext:remove',
  ExtensionsSetEnabled: 'ext:set-enabled',
  ExtensionsInstallFromUrl: 'ext:install-from-url',
  ExtensionsGetPinned: 'ext:get-pinned',
  ExtensionsSetPinned: 'ext:set-pinned',
  ExtensionOpenPopup: 'ext:open-popup',
  ExtensionGetDiagnostics: 'ext:get-diagnostics',
  ExtensionGetErrors: 'ext:get-errors',
  ExtensionGetBackgroundStatus: 'ext:get-background-status',
  ExtensionGetUnsupportedApis: 'ext:get-unsupported-apis',
  ExtensionGetStorage: 'ext:get-storage',
  ExtensionSetStorage: 'ext:set-storage',
  ExtensionRemoveStorage: 'ext:remove-storage',
  Print: 'browser:print',
  RestoreClosedTab: 'browser:restore-closed-tab',
  GetPageSource: 'browser:get-page-source',

  // Passkeys & WebAuthn
  GetSecurityDiagnostics: 'browser:get-security-diagnostics',
  AuthenticateOS: 'browser:authenticate-os',
  PasskeysGetAll: 'pw:passkeys-get-all',
  PasskeysDelete: 'pw:passkeys-delete',
  WebAuthnCreate: 'webauthn:create',
  WebAuthnGet: 'webauthn:get',
  
  // WebRTC Screen Share
  ScreenShareRequest: 'browser:screen-share-request',
  GetDesktopSources: 'browser:get-desktop-sources',
  ScreenShareReply: 'browser:screen-share-reply',
  PasskeysPromptSave: 'passkeys:prompt-save',
  PasskeysPromptSelect: 'passkeys:prompt-select',
  PasskeysSaveConfirm: 'passkeys:save-confirm',
  PasskeysSelectConfirm: 'passkeys:select-confirm',

  // Media Capabilities
  GetMediaCapabilities: 'browser:get-media-capabilities',

  // Autofill (Addresses & Payments)
  AutofillGetAddresses: 'autofill:get-addresses',
  AutofillSaveAddress: 'autofill:save-address',
  AutofillUpdateAddress: 'autofill:update-address',
  AutofillDeleteAddress: 'autofill:delete-address',
  AutofillGetPaymentMethods: 'autofill:get-payment-methods',
  AutofillSavePaymentMethod: 'autofill:save-payment-method',
  AutofillUpdatePaymentMethod: 'autofill:update-payment-method',
  AutofillDeletePaymentMethod: 'autofill:delete-payment-method',
  AutofillPromptSaveAddress: 'autofill:prompt-save-address',
  AutofillPromptSavePayment: 'autofill:prompt-save-payment',
  AutofillGetDecryptedPayment: 'autofill:get-decrypted-payment',
  AutofillAddressSaveConfirm: 'autofill:address-save-confirm',
  AutofillPaymentSaveConfirm: 'autofill:payment-save-confirm',
  InstallPWA: 'browser:install-pwa',
  ShowPwaInstallPrompt: 'browser:show-pwa-install-prompt',
  // PWA Management
  PwaFetchManifest: 'pwa:fetch-manifest',
  PwaInstall: 'pwa:install',
  PwaUninstall: 'pwa:uninstall',
  PwaLaunch: 'pwa:launch',
  PwaGetAll: 'pwa:get-all',
  PwaGet: 'pwa:get',
  OpenTaskManager: 'browser:open-task-manager',
  KillProcess: 'browser:kill-process',
  FetchHtml: 'browser:fetch-html',
  GenerateAIResponse: 'browser:generate-ai-response',
  TestAIConnection: 'browser:test-ai-connection',
  PrivacyStats: 'browser:privacy-stats',
  ClearBrowsingData: 'browser:clear-browsing-data',
  ClearCache: 'browser:clear-cache',
  // Safe Browsing
  SafeBrowsingGetDiagnostics: 'safe-browsing:get-diagnostics',
  SafeBrowsingSetMode: 'safe-browsing:set-mode',
  SafeBrowsingUpdateThreats: 'safe-browsing:update-threats',
  SafeBrowsingClearBypasses: 'safe-browsing:clear-bypasses',
  // Identity / User Agent
  IdentityGetMode: 'identity:get-mode',
  IdentitySetMode: 'identity:set-mode',
  IdentityGetProfile: 'identity:get-profile',
  IdentitySetCustomProfile: 'identity:set-custom-profile',
  IdentityGetDiagnostics: 'identity:get-diagnostics',
  IdentityGetSiteOverrides: 'identity:get-site-overrides',
  IdentityAddSiteOverride: 'identity:add-site-override',
  IdentityRemoveSiteOverride: 'identity:remove-site-override',
  // Adblock
  AdblockGetDiagnostics: 'adblock:get-diagnostics',
  AdblockGetBlockedRequests: 'adblock:get-blocked-requests',
  AdblockSetBlockingMode: 'adblock:set-blocking-mode',
  AdblockGetSiteExceptions: 'adblock:get-site-exceptions',
  AdblockSetSiteException: 'adblock:set-site-exception',
  AdblockRemoveSiteException: 'adblock:remove-site-exception',
  AdblockGetFilterLists: 'adblock:get-filter-lists',
  AdblockToggleFilterList: 'adblock:toggle-filter-list',
  AdblockAddRemoteFilterList: 'adblock:add-remote-filter-list',
  SetSplitView: 'browser:set-split-view',
  // Data Import
  ImportFromChrome: 'browser:import-from-chrome',
  // Updates
  CheckForUpdates: 'updater:check',
  DownloadUpdate: 'updater:download',
  InstallUpdate: 'updater:install',
  UpdateStatusChanged: 'updater:status-changed',

  // Google OAuth
  GoogleSignIn: 'google:sign-in',
  GoogleSignOut: 'google:sign-out',
  GoogleGetAccount: 'google:get-account',
  GoogleGetSyncStatus: 'google:get-sync-status',

  // Spellcheck
  SpellcheckSetLanguages: 'spellcheck:set-languages',
  SpellcheckGetLanguages: 'spellcheck:get-languages',

  // DevTools
  DevToolsAttach: 'devtools:attach',
  DevToolsDetach: 'devtools:detach',
  DevToolsSend: 'devtools:send',
  DevToolsEvent: 'devtools:event',
  DevToolsDetached: 'devtools:detached',

  // Chrome Web Store
  WebStoreSearch: 'webstore:search',
  WebStoreGetDetails: 'webstore:get-details',
  WebStoreGetFeatured: 'webstore:get-featured',
  WebStoreGetByCategory: 'webstore:get-by-category',
  WebStoreInstall: 'webstore:install',

  // Real-time Sync
  SyncStatus: 'sync:status',
  SyncGetDevices: 'sync:get-devices',
  SyncRevokeDevice: 'sync:revoke-device',
  SyncPushUpdate: 'sync:push-update',
  // Delta Sync
  SyncGetDeltaState: 'sync:get-delta-state',
  SyncGetPendingChanges: 'sync:get-pending-changes',
  SyncForceDeltaSync: 'sync:force-delta-sync',
  SyncCompactJournal: 'sync:compact-journal',

  // Hardware Choosers
  HardwareSelectDevice: 'hardware:select-device',
  HardwareCancelChooser: 'hardware:cancel-chooser',
  HardwarePrompt: 'hardware:prompt',

  // Accessibility
  SetCaretBrowsing: 'accessibility:set-caret-browsing',
  GetCaretBrowsing: 'accessibility:get-caret-browsing',

  // Diagnostics
  LogRendererError: 'browser:log-renderer-error',
} as const;

export interface SyncDevice {
  id: string;
  name: string;
  type: 'desktop' | 'mobile' | 'tablet';
  lastSeen: number;
  isCurrent: boolean;
}

export interface SyncStatusResult {
  lastSyncTime: number;
  connectionState: 'connected' | 'disconnected' | 'error';
  pendingOps: number;
  error?: string;
}

export interface HardwareDevice {
  id: string;
  name: string;
  vendorId?: string;
  productId?: string;
}

export interface HardwarePromptEvent {
  requestId: string;
  type: 'usb' | 'serial' | 'bluetooth';
  devices: HardwareDevice[];
  origin: string;
}

export interface PrivacyStatsResult {
  totalBlocked: number;
  topDomains: Array<{ domain: string; count: number }>;
  blockedLast24h: number[];
}

export interface AdblockDiagnosticsResult {
  totalRules: number;
  networkRules: number;
  cosmeticRules: number;
  totalBlocked: number;
  topDomains: Array<{ domain: string; count: number }>;
  blockingMode: string;
  filterLists: Array<{ id: string; name: string; enabled: boolean; ruleCount: number; isBuiltIn: boolean }>;
  lastRuleUpdate: number;
  recentBlocked: Array<{ url: string; hostname: string; timestamp: number }>;
}

export interface SetSplitViewPayload {
  windowId: string;
  primaryTabId: string;
  secondaryTabId: string | null;
}

export interface ImportFromChromePayload {
  types: ('bookmarks' | 'history' | 'passwords')[];
}

export interface ImportFromChromeResult {
  bookmarks: number;
  history: number;
  passwords: number;
  errors: string[];
}

export type UpdateStatus = 'idle' | 'checking' | 'update-available' | 'update-not-available' | 'downloading' | 'downloaded' | 'error';

export interface UpdateStatusEvent {
  status: UpdateStatus;
  version?: string;
  percent?: number;
  error?: string;
}


// ---------------------------------------------------------------------------
// Payload types
// ---------------------------------------------------------------------------
export interface TabCreatePayload {
  id?: string;
  url?: string;
  background?: boolean;
  pinned?: boolean;
  windowId: string;
}
export interface TabCreateResult {
  tabId: string;
  tab: Partial<Tab>;
}
export interface NavigatePayload {
  tabId: string;
  url: string;
  windowId: string;
}
export interface SetZoomPayload {
  tabId: string;
  factor: number;
  windowId: string;
}
export interface FindInPagePayload {
  tabId: string;
  query: string;
  forward: boolean;
  findNext: boolean;
  matchCase?: boolean;
  windowId: string;
}
export interface TabUpdatedEvent {
  tabId: string;
  windowId: string;
  url?: string;
  title?: string;
  favicon?: string | null;
  loading?: boolean;
  muted?: boolean;
  audible?: boolean;
  asleep?: boolean;
  sleepReason?: 'manual' | 'timeout' | 'memory' | 'crash' | 'security';
  blockedCount?: number;
  isPrivate?: boolean;
}

export interface NavStateEvent {
  tabId: string;
  windowId: string;
  canGoBack: boolean;
  canGoForward: boolean;
  url: string;
  certificate?: CertificateInfo;
}
export interface DownloadProgressEvent {
  id: number;
  receivedBytes?: number;
  totalBytes?: number;
  state: DownloadItem['state'];
  filename?: string;
  url?: string;
  savePath?: string | null;
}
export interface WindowStateEvent {
  isMaximized: boolean;
  isFullScreen: boolean;
}
export interface TerminalStartPayload {
  tabId: string;
  shell?: 'default' | 'cmd' | 'powershell' | 'bash';
  /** Optional working directory; defaults to user's home. */
  cwd?: string;
  /** Initial PTY size in characters. Defaults to 80×24 if omitted. */
  cols?: number;
  rows?: number;
}
export interface TerminalInputPayload {
  tabId: string;
  data: string;
}
export interface TerminalResizePayload {
  tabId: string;
  cols: number;
  rows: number;
}
export interface TerminalOutputEvent {
  tabId: string;
  /**
   * Origin of the bytes:
   *  - 'pty': raw PTY output (stdout+stderr merged, includes ANSI codes)
   *  - 'system': messages we inject ourselves (start banner, exit banner)
   * The renderer pipes both into xterm; system messages may be styled with
   * ANSI escape codes for colour.
   */
  stream: 'pty' | 'system';
  data: string;
  exitCode?: number | null;
}

export interface MemoryStatsEvent {
  /** Total private memory used by all processes in MB */
  totalMB: number;
  /** Private memory of the main/renderer shell process in MB */
  shellMB: number;
  /**
   * Memory used by all non-tab Chromium processes — main browser process,
   * GPU process, utility processes (network/audio/storage), and anything
   * else we couldn't attribute to a specific tab. Together with shellMB
   * and the tabsMB values this should sum to roughly totalMB.
   */
  systemMB: number;
  /**
   * Per-tab memory in MB, keyed by tabId. When several tabs share a renderer
   * process (process-per-site), the process's memory is split evenly across
   * those tabs as an approximation — most of the memory is genuinely shared
   * so the per-tab attribution is fuzzy by nature.
   */
  tabsMB: Record<string, number>;
  /** Number of active (non-suspended) tabs */
  activeTabs: number;
  /** Number of asleep (discarded) tabs */
  asleepTabs?: number;
  /**
   * PID to tabIds map. Allows the UI to show which tabs share a process.
   * Keys are stringified PIDs.
   */
  tabGroupsByPid?: Record<string, string[]>;
}

export interface TabSleepStateChangedEvent {
  tabId: string;
  windowId: string;
  asleep: boolean;
  reason?: 'manual' | 'timeout' | 'memory' | 'crash' | 'security';
}

export interface OverlayStatePayload {
  hideViews?: boolean;
  rightOffset?: number;
  topOffset?: number;
}

export interface ToggleMemoryPopupPayload {
  rectBottom: number;
  tabsData: Record<string, string>;
}

/**
 * Names of the toolbar popups served by the popup-window-manager. Anything
 * added here also needs a renderer-side route in App.tsx.
 */
export type ToolbarPopupName = 'media' | 'browser-menu' | 'memory' | 'profile' | 'extensions' | 'downloads';

export interface ToggleToolbarPopupPayload {
  /** Logical popup name — selects which React component is rendered inside. */
  name: ToolbarPopupName;
  /**
   * Anchor rect in window-content coordinates (the same coords React's
   * getBoundingClientRect returns). The popup is positioned so its top-right
   * corner sits just below the trigger button.
   */
  anchor: { top: number; right: number; bottom: number; left: number };
  /** Popup size — caller knows how big its content is. */
  width: number;
  height: number;
  /**
   * Free-form, JSON-serializable extras forwarded to the popup window via
   * URL query string. Used for one-shot data (e.g. tab titles for memory).
   */
  extras?: Record<string, string>;
}

// Media controls
export interface MediaStateChangedEvent {
  tabId: string;
  windowId: string;
  playing: boolean;
  metadata: {
    title?: string;
    artist?: string;
    album?: string;
    artworkUrl?: string;
  } | null;
  position?: {
    currentTime: number;
    duration: number;
  };
  favicon?: string | null;
  tabTitle?: string;
  /** True when the active media element is in document picture-in-picture. */
  pictureInPicture?: boolean;
  /** Origin/host of the playing tab — used to show the source row in the popup. */
  origin?: string;
}

export type MediaAction =
  | 'play'
  | 'pause'
  | 'previoustrack'
  | 'nexttrack'
  | 'seekto'
  | 'seekforward'
  | 'seekbackward'
  | 'stop'
  | 'pip';

export interface MediaActionPayload {
  tabId: string;
  action: MediaAction;
  seekTime?: number;
}

// Password Manager payloads
export interface PasswordsSavePayload {
  origin: string;
  actionUrl: string;
  usernameElement: string;
  passwordElement: string;
  usernameValue: string;
  passwordValue: string;
  displayName: string;
  avatarUrl: string;
}

export interface PasswordsUpdatePayload {
  id: number;
  usernameValue?: string;
  passwordValue?: string;
  displayName?: string;
}

export interface PasswordsForUrlPayload {
  url: string;
}

export interface PasswordsSearchPayload {
  query: string;
}

export interface CookieRecord {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  session: boolean;
  expirationDate?: number;
  sameSite?: 'unspecified' | 'no_restriction' | 'lax' | 'strict';
}

export interface CookiesGetPayload {
  domain?: string;
  name?: string;
}

export interface CookiesSetPayload {
  url: string;
  name: string;
  value: string;
  domain?: string;
  path?: string;
  secure?: boolean;
  httpOnly?: boolean;
  expirationDate?: number;
  sameSite?: 'unspecified' | 'no_restriction' | 'lax' | 'strict';
}

export interface CookiesRemovePayload {
  url: string;
  name: string;
}

// ---------------------------------------------------------------------------
// Cast types
// ---------------------------------------------------------------------------
export interface CastDevice {
  id: string;
  name: string;
  host: string;
  port: number;
  type: 'chromecast' | 'dial';
  model?: string;
}

// ---------------------------------------------------------------------------
// Task Manager types
// ---------------------------------------------------------------------------
export interface TaskManagerEntry {
  tabId: string;
  title: string;
  url: string;
  favicon: string | null;
  pid: number;
  memoryMB: number;
  cpuPercent: number;
  processType: 'tab' | 'shell' | 'gpu' | 'utility' | 'other';
  asleep: boolean;
}

// ---------------------------------------------------------------------------
// Chrome Web Store types
// ---------------------------------------------------------------------------
export interface WebStoreItem {
  id: string;
  name: string;
  description: string;
  shortDescription: string;
  version: string;
  author: string;
  rating: number;
  ratingCount: number;
  users: string;
  iconUrl: string;
  screenshots: string[];
  category: string;
  homepageUrl: string;
  permissions: string[];
  size: string;
  lastUpdated: string;
  manifestVersion: number;
}

export interface ClearBrowsingDataPayload {
  history?: boolean;
  cookies?: boolean;
  cache?: boolean;
  passwords?: boolean;
  timeRange?: 'hour' | 'day' | 'week' | 'month' | 'all';
  sinceMs?: number;
}

export interface GoogleAccountInfo {
  id: string;
  email: string;
  name: string;
  avatar: string;
}

export const WEBSTORE_CATEGORIES = [
  'productivity',
  'tools',
  'accessibility',
  'developer-tools',
  'social-communication',
  'fun',
  'photos',
  'search-tools',
  'shopping',
  'security-privacy',
  'news-weather',
  'blogging',
  'education',
  'entertainment',
  'games',
  'language-learning',
] as const;

export type WebStoreCategory = typeof WEBSTORE_CATEGORIES[number];

export interface WebStoreSearchResult {
  items: WebStoreItem[];
  total: number;
}

// ---------------------------------------------------------------------------
// Bridge interface (window.bridge)
// ---------------------------------------------------------------------------
export interface BrowserBridge {
  // Tabs
  createTab: (payload?: TabCreatePayload) => Promise<TabCreateResult>;
  closeTab: (tabId: string) => Promise<void>;
  switchTab: (tabId: string) => Promise<void>;
  /** Discard a tab's renderer to reclaim memory. */
  sleepTab: (tabId: string) => Promise<void>;
  /** Recreate a discarded tab's renderer and reload the page. */
  wakeTab: (tabId: string) => Promise<void>;
  /** Sync pinned state to main so pinned tabs are exempt from auto-sleep. */
  setTabPinned: (tabId: string, pinned: boolean) => Promise<void>;
  setTabMuted: (tabId: string, muted: boolean) => Promise<void>;
  tearOutTab: (tabId: string) => Promise<void>;
  getTabsForWindow: () => Promise<Tab[]>;
  getAllTabs: () => Promise<Tab[]>;
  // Navigation
  navigate: (payload: NavigatePayload) => Promise<void>;
  goBack: (tabId: string) => Promise<void>;
  goForward: (tabId: string) => Promise<void>;
  reload: (tabId: string) => Promise<void>;
  stop: (tabId: string) => Promise<void>;
  hardReload: (tabId: string) => Promise<void>;
  // Zoom
  setZoom: (payload: SetZoomPayload) => Promise<void>;
  // DevTools
  openDevTools: (tabId: string) => Promise<void>;
  // Find in page
  findInPage: (payload: FindInPagePayload) => Promise<void>;
  stopFindInPage: (tabId: string) => Promise<void>;
  // Window controls
  windowMinimize: () => Promise<void>;
  windowMaximize: () => Promise<void>;
  windowClose: () => Promise<void>;
  windowIsMaximized: () => Promise<boolean>;
  requestNewWindow: () => Promise<void>;
  newIncognitoWindow: () => Promise<void>;
  setShellHeight: (height: number) => Promise<void>;
  setShellLeftOffset: (offset: number) => Promise<void>;
  setOverlayState: (state: OverlayStatePayload) => Promise<void>;
  // History
  getHistory: (limit?: number) => Promise<HistoryEntry[]>;
  searchHistory: (query: string) => Promise<HistoryEntry[]>;
  deleteHistory: (id: number) => Promise<void>;
  clearHistory: (sinceMs?: number) => Promise<void>;
  getMostVisited: () => Promise<HistoryEntry[]>;
  // Bookmarks
  getBookmarks: () => Promise<Bookmark[]>;
  addBookmark: (b: Bookmark) => Promise<Bookmark>;
  removeBookmark: (url: string) => Promise<void>;
  updateBookmark: (b: Bookmark) => Promise<void>;
  searchBookmarks: (query: string) => Promise<Bookmark[]>;
  // Bookmark Folders
  getBookmarkFolders: () => Promise<string[]>;
  addBookmarkFolder: (name: string) => Promise<void>;
  renameBookmarkFolder: (oldName: string, newName: string) => Promise<void>;
  deleteBookmarkFolder: (name: string) => Promise<void>;
  exportBookmarksHtml: () => Promise<boolean>;
  importBookmarksHtml: () => Promise<boolean>;
  exportBookmarksJson: () => Promise<boolean>;
  importBookmarksJson: () => Promise<boolean>;
  exportHistoryJson: () => Promise<boolean>;
  importHistoryJson: () => Promise<boolean>;
  // Reading List
  getReadingList: () => Promise<ReadingListItem[]>;
  addReadingListItem: (b: { url: string; title: string; favicon?: string | null }) => Promise<ReadingListItem>;
  updateReadingListItem: (id: number, status: number) => Promise<void>;
  removeReadingListItem: (url: string) => Promise<void>;
  // Tab Groups
  getTabGroups: () => Promise<TabGroup[]>;
  upsertTabGroup: (g: TabGroup) => Promise<void>;
  deleteTabGroup: (id: string) => Promise<void>;
  // Session & Profiles
  saveSessionTabs: (tabs: SessionTab[]) => Promise<void>;
  getSessionTabs: () => Promise<SessionTab[]>;
  switchProfile: (profileId: string) => Promise<void>;
  deleteProfileData: (profileId: string) => Promise<void>;
  getTabThumbnail: (tabId: string) => Promise<string | null>;
  // Shortcuts
  getShortcuts: () => Promise<Array<{ action: string; key: string }>>;
  updateShortcut: (action: string, key: string) => Promise<void>;
  resetShortcuts: () => Promise<void>;
  // Downloads
  getDownloads: () => Promise<DownloadItem[]>;
  cancelDownload: (id: number) => Promise<void>;
  pauseDownload: (id: number) => Promise<void>;
  resumeDownload: (id: number) => Promise<void>;
  openDownload: (id: number) => Promise<void>;
  showDownloadInFolder: (id: number) => Promise<void>;
  clearDownloads: () => Promise<void>;
  removeDownload: (id: number) => Promise<void>;
  // Settings
  getSettings: () => Promise<AppSettings>;
  setSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
  resetSettings: () => Promise<AppSettings>;
  onSettingsChanged: (cb: (settings: AppSettings) => void) => () => void;
  pickDownloadLocation: () => Promise<string | null>;
  openFolder: (folderPath: string) => Promise<boolean>;
  getCookies: (payload?: CookiesGetPayload) => Promise<CookieRecord[]>;
  setCookie: (payload: CookiesSetPayload) => Promise<void>;
  removeCookie: (payload: CookiesRemovePayload) => Promise<void>;
  removeCookiesForDomain: (domain: string) => Promise<void>;
  clearAllCookies: () => Promise<void>;
  // Omnibox
  omniboxSuggest: (query: string) => Promise<OmniboxSuggestion[]>;
  startTerminal: (payload: TerminalStartPayload) => Promise<void>;
  sendTerminalInput: (payload: TerminalInputPayload) => Promise<void>;
  stopTerminal: (tabId: string) => Promise<void>;
  resizeTerminal: (payload: { tabId: string; cols: number; rows: number }) => Promise<void>;
  // Events
  onTabUpdated: (cb: (e: TabUpdatedEvent) => void) => () => void;
  onNavState: (cb: (e: NavStateEvent) => void) => () => void;
  onDownloadProgress: (cb: (e: DownloadProgressEvent) => void) => () => void;
  onWindowStateChanged: (cb: (e: WindowStateEvent) => void) => () => void;
  onFoundInPage: (cb: (e: FindInPageResult & { tabId: string }) => void) => () => void;
  onNewTabRequested: (cb: (url?: string) => void) => () => void;
  requestNewTab: (url?: string) => Promise<void>;
  onTerminalOutput: (cb: (e: TerminalOutputEvent) => void) => () => void;
  onMemoryStats: (cb: (e: MemoryStatsEvent) => void) => () => void;
  onTabSleepStateChanged: (cb: (e: TabSleepStateChangedEvent) => void) => () => void;
  toggleMemoryPopup: (payload: ToggleMemoryPopupPayload) => Promise<void>;
  onMemoryPopupClosed: (cb: () => void) => () => void;
  toggleToolbarPopup: (payload: ToggleToolbarPopupPayload) => Promise<void>;
  onToolbarPopupClosed: (cb: (name: ToolbarPopupName) => void) => () => void;
  // Media controls
  getCurrentMediaState: () => Promise<MediaStateChangedEvent | null>;
  onMediaStateChanged: (cb: (e: MediaStateChangedEvent) => void) => () => void;
  mediaAction: (payload: MediaActionPayload) => Promise<void>;
  // Search by Image helper
  searchByImage: (base64Data: string) => Promise<string | null>;
  // Password Manager
  getAllPasswords: () => Promise<PasswordEntry[]>;
  getPasswordsForUrl: (payload: PasswordsForUrlPayload) => Promise<PasswordEntry[]>;
  savePassword: (payload: PasswordsSavePayload) => Promise<PasswordEntry>;
  updatePassword: (payload: PasswordsUpdatePayload) => Promise<PasswordEntry>;
  deletePassword: (id: number) => Promise<void>;
  searchPasswords: (payload: PasswordsSearchPayload) => Promise<PasswordEntry[]>;
  generatePassword: () => Promise<PasswordGeneration>;
  revealPassword: (id: number) => Promise<PasswordEntry>;
  passwordsExport: () => Promise<void>;
  passwordsImport: () => Promise<{ count: number; errors: string[] } | null>;
  onPasswordsPromptSave: (cb: (e: PasswordSavePrompt) => void) => () => void;
  getSitePermissions: (payload: { origin: string }) => Promise<Array<{ permission: string; setting: 'allow' | 'block' | 'ask' }>>;
  getAllSitePermissions: () => Promise<Array<{ origin: string; permission: string; setting: 'allow' | 'block' | 'ask' }>>;
  setSitePermission: (payload: { origin: string; permission: string; setting: 'allow' | 'block' | 'ask' }) => Promise<void>;
  deleteOriginPermissions: (payload: { origin: string }) => Promise<void>;
  bypassSafeBrowsing: (payload: { url: string }) => Promise<void>;
  // Extensions
  loadExtension: () => Promise<any>;
  getExtensions: () => Promise<any[]>;
  removeExtension: (id: string) => Promise<void>;
  setExtensionEnabled: (id: string, enabled: boolean) => Promise<void>;
  installExtensionFromUrl: (url: string) => Promise<{ id: string; name: string; version: string }>;
  getPinnedExtensions: () => Promise<string[]>;
  setPinnedExtensions: (ids: string[]) => Promise<void>;
  openExtensionPopup: (extensionId: string) => Promise<void>;
  print: (tabId: string) => Promise<void>;
  restoreClosedTab: () => Promise<{ tabId: string; url: string; title: string; favicon?: string | null } | null>;
  getPageSource: (payload: { tabId: string; url?: string }) => Promise<string>;

  // Passkeys & WebAuthn
  getSecurityDiagnostics: () => Promise<{
    sandboxEnabled: boolean;
    contextIsolationEnabled: boolean;
    processPerSiteEnabled: boolean;
    activeProcesses: { pid: number; url: string; type: string }[];
  }>;
  authenticateOS: (reason: string) => Promise<{ success: boolean; error?: string }>;
  getPasskeys: () => Promise<PasskeyEntry[]>;
  deletePasskey: (id: number) => Promise<void>;
  onPasskeyPromptSave: (cb: (e: { txId: string; rpId: string; userName: string; userDisplayName: string }) => void) => () => void;
  onPasskeyPromptSelect: (cb: (e: { txId: string; rpId: string; credentials: PasskeyEntry[] }) => void) => () => void;
  confirmPasskeySave: (txId: string, confirm: boolean, useNative?: boolean) => Promise<void>;
  confirmPasskeySelect: (txId: string, credentialId: string | null) => Promise<void>;

  // Autofill (Addresses & Payments)
  getAddresses: () => Promise<AddressEntry[]>;
  saveAddress: (address: Omit<AddressEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: number }) => Promise<AddressEntry>;
  deleteAddress: (id: number) => Promise<void>;
  getPaymentMethods: () => Promise<PaymentMethodEntry[]>;
  savePaymentMethod: (payment: Omit<PaymentMethodEntry, 'id' | 'createdAt' | 'updatedAt'> & { realCardNumber?: string; realCvc?: string; id?: number }) => Promise<PaymentMethodEntry>;
  deletePaymentMethod: (id: number) => Promise<void>;
  onAutofillPromptSaveAddress: (cb: (e: Omit<AddressEntry, 'id' | 'createdAt' | 'updatedAt'> & { isUpdate?: boolean; existingId?: number }) => void) => () => void;
  onAutofillPromptSavePayment: (cb: (e: Omit<PaymentMethodEntry, 'id' | 'createdAt' | 'updatedAt'> & { realCardNumber: string; realCvc: string; isUpdate?: boolean; existingId?: number }) => void) => () => void;
  confirmAddressSave: (confirm: boolean) => Promise<void>;
  confirmPaymentSave: (confirm: boolean) => Promise<void>;
  getDecryptedPaymentMethod: (id: number) => Promise<any>;
  installPWA: (payload: { url: string; title: string; favicon?: string | null }) => Promise<void>;
  showPwaInstallPrompt: (payload: { url: string; title: string; favicon?: string | null }) => Promise<void>;
  onShowPwaInstallPrompt: (cb: (e: { url: string; title: string; favicon: string | null }) => void) => () => void;
  openTaskManager: () => Promise<void>;
  killProcess: (pid: number) => Promise<void>;

  // Task Manager
  getTaskManagerStats: () => Promise<TaskManagerEntry[]>;
  endTask: (tabId: string) => Promise<void>;

  // Page Translation
  translateText: (payload: { text: string; sourceLang: string; targetLang: string }) => Promise<string>;
  translateGetLanguages: () => Promise<Array<{ code: string; name: string }>>;
  translatePage: (payload: { tabId: string; targetLang: string }) => Promise<void>;

  // Cast / Media Router
  castStartDiscovery: () => Promise<void>;
  castStopDiscovery: () => Promise<void>;
  castGetDevices: () => Promise<CastDevice[]>;
  castLaunchApp: (payload: { deviceId: string; appName: string; payload?: string }) => Promise<boolean>;

  // Reader Mode
  fetchHtml: (url: string) => Promise<string>;

  // AI Services
  generateAIResponse: (payload: { query: string; config: { provider: 'openai' | 'anthropic'; apiKey: string; model?: string } }) => Promise<string>;
  testAIConnection: (payload: { provider: 'openai' | 'anthropic'; apiKey: string; model?: string }) => Promise<{ success: boolean; message: string }>;

  // Privacy Protection
  getPrivacyStats: () => Promise<PrivacyStatsResult>;
  clearBrowsingData: (payload?: ClearBrowsingDataPayload) => Promise<void>;
  clearCache: () => Promise<void>;

  // Adblock
  adblockGetDiagnostics: () => Promise<AdblockDiagnosticsResult>;
  adblockSetBlockingMode: (mode: string) => Promise<void>;
  adblockGetSiteExceptions: () => Promise<string[]>;
  adblockSetSiteException: (origin: string, enabled: boolean) => Promise<void>;
  adblockGetFilterLists: () => Promise<Array<{ id: string; name: string; enabled: boolean; ruleCount: number; isBuiltIn: boolean }>>;
  adblockToggleFilterList: (id: string, enabled: boolean) => Promise<void>;
  adblockAddRemoteFilterList: (url: string, name: string) => Promise<void>;

  // Split View
  setSplitView: (payload: Omit<SetSplitViewPayload, 'windowId'>) => Promise<void>;

  // Data Import
  importFromChrome: (payload: ImportFromChromePayload) => Promise<ImportFromChromeResult>;

  // Updates
  checkForUpdates: () => Promise<void>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => Promise<void>;
  onUpdateStatusChanged: (cb: (e: UpdateStatusEvent) => void) => () => void;

  // Google OAuth
  googleSignIn: () => Promise<GoogleAccountInfo | null>;
  googleSignOut: () => Promise<void>;
  googleGetAccount: () => Promise<GoogleAccountInfo | null>;
  googleGetSyncStatus: () => Promise<{ signedIn: boolean; lastSynced: number | null; email: string | null }>;

  // Spellcheck
  spellcheckSetLanguages: (languages: string[]) => Promise<void>;
  spellcheckGetLanguages: () => Promise<string[]>;

  // Media Capabilities
  getMediaCapabilities: () => Promise<{ hasWidevine: boolean; hasH264: boolean; hasHEVC: boolean; canPlayProprietary: boolean; hardwareAccelerationEnabled: boolean; }>;

  // WebRTC Screen Share
  onScreenShareRequest: (cb: (e: { requestId: string; url: string }) => void) => () => void;
  getDesktopSources: (options: { types: ('window' | 'screen')[] }) => Promise<Array<{ id: string; name: string; thumbnailData: string; displayId: string; }>>;
  replyScreenShare: (requestId: string, sourceId: string | null) => Promise<void>;

  // DevTools
  devtoolsAttach: (tabId: string) => Promise<void>;
  devtoolsDetach: (tabId: string) => Promise<void>;
  devtoolsSend: (tabId: string, method: string, params?: any) => Promise<any>;
  onDevToolsEvent: (cb: (e: { method: string; params: any }) => void) => () => void;
  onDevToolsDetached: (cb: () => void) => () => void;

  // Chrome Web Store
  webstoreSearch: (query: string) => Promise<WebStoreItem[]>;
  webstoreGetDetails: (id: string) => Promise<WebStoreItem | null>;
  webstoreGetFeatured: () => Promise<WebStoreItem[]>;
  webstoreGetByCategory: (category: string) => Promise<WebStoreItem[]>;
  webstoreInstall: (id: string, name: string) => Promise<{ id: string; name: string; version: string }>;

  // Real-time Sync
  getSyncStatus: () => Promise<SyncStatusResult>;
  getSyncDevices: () => Promise<SyncDevice[]>;
  revokeSyncDevice: (deviceId: string) => Promise<void>;

  // Hardware Choosers
  onHardwarePrompt: (cb: (e: HardwarePromptEvent) => void) => () => void;
  selectHardwareDevice: (requestId: string, deviceId: string | null) => Promise<void>;

  // Accessibility
  setCaretBrowsing: (enabled: boolean) => Promise<void>;
  getCaretBrowsing: () => Promise<boolean>;

  // Diagnostics — fire-and-forget renderer error forwarding to the main-process log file.
  logRendererError: (payload: { kind: string; message: string; stack?: string }) => void;

  // Platform

  platform: NodeJS.Platform;
  windowId: string;
  profileId: string;
  isIncognito: boolean;
  isPwa?: boolean;
  pwaUrl?: string;
}
