/**
 * Runtime IPC payload validation + rate limiting.
 *
 * Threat model: a compromised renderer (e.g., XSS in a future settings page)
 * could send malformed or malicious IPC payloads to the main process. This
 * module defines strict schemas for every channel and wraps `ipcMain.handle`
 * to validate and rate-limit before the real handler runs.
 *
 * If validation fails, the call rejects with a generic error. We never echo
 * the bad payload back to the renderer.
 */
import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { z, type ZodTypeAny } from 'zod';
import { IPC } from '../../shared/ipc-types';

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const TabId = z.string().uuid();
const SafeUrl = z.string().min(1).max(8192);
const SafeQuery = z.string().max(4096);
const ShellMetric = z.preprocess((value) => {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.min(2000, Math.round(num))) : 0;
}, z.number().int().min(0).max(2000));

export const Schemas = {
  [IPC.TabCreate]: z.object({
    url: SafeUrl.optional(),
    background: z.boolean().optional(),
    windowId: z.string(),
  }),
  [IPC.RequestNewTab]: z.object({
    windowId: z.string(),
    url: SafeUrl.optional(),
  }),
  [IPC.TabClose]: TabId,
  [IPC.TabSwitch]: z.object({
    windowId: z.string(),
    tabId: TabId,
  }),
  [IPC.TabSleep]: TabId,
  [IPC.TabWake]: TabId,
  [IPC.TabSetPinned]: z.object({ tabId: TabId, pinned: z.boolean() }),
  [IPC.TabSetMuted]: z.object({ tabId: TabId, muted: z.boolean() }),

  [IPC.Navigate]: z.object({ tabId: TabId, url: SafeUrl, windowId: z.string() }),
  [IPC.GoBack]: TabId,
  [IPC.GoForward]: TabId,
  [IPC.Reload]: TabId,
  [IPC.HardReload]: TabId,
  [IPC.Stop]: TabId,

  [IPC.SetZoom]: z.object({ tabId: TabId, factor: z.number().min(0.25).max(5), windowId: z.string() }),
  [IPC.OpenDevTools]: TabId,

  [IPC.FindInPage]: z.object({
    tabId: TabId,
    query: SafeQuery,
    forward: z.boolean(),
    findNext: z.boolean(),
    windowId: z.string(),
  }),
  [IPC.StopFindInPage]: TabId,

  [IPC.WindowMinimize]: z.string(),
  [IPC.WindowMaximize]: z.string(),
  [IPC.WindowClose]: z.string(),
  [IPC.WindowIsMaximized]: z.string(),
  [IPC.ShellHeight]: z.object({
    windowId: z.string(),
    height: ShellMetric,
  }),
  [IPC.ShellLeftOffset]: z.object({
    windowId: z.string(),
    offset: ShellMetric,
  }),

  [IPC.HistoryGetAll]: z.number().int().min(1).max(10000).optional(),
  [IPC.HistorySearch]: SafeQuery,
  [IPC.HistoryDelete]: z.number().int().positive(),
  [IPC.HistoryClear]: z.number().int().min(0).optional(),
  [IPC.HistoryMostVisited]: z.undefined().optional(),

  [IPC.BookmarksGet]: z.undefined().optional(),
  [IPC.BookmarkAdd]: z.object({
    id: z.number().int().positive().optional(),
    url: SafeUrl,
    title: z.string().min(1).max(2048),
    favicon: z.string().max(8192).nullable(),
    folder: z.string().max(256).default('Bookmarks bar'),
    createdAt: z.number().int().nonnegative(),
    position: z.number().int().nonnegative().default(0),
  }),
  [IPC.BookmarkRemove]: SafeUrl,
  [IPC.BookmarkUpdate]: z.object({
    id: z.number().int().positive(),
    url: SafeUrl,
    title: z.string().min(1).max(2048),
    favicon: z.string().max(8192).nullable(),
    folder: z.string().max(256),
    createdAt: z.number().int().nonnegative(),
    position: z.number().int().nonnegative(),
  }),
  [IPC.BookmarkSearch]: SafeQuery,

  [IPC.BookmarkFoldersGet]: z.undefined().optional(),
  [IPC.BookmarkFolderAdd]: z.string().min(1).max(256),
  [IPC.BookmarkFolderRename]: z.object({
    oldName: z.string().min(1).max(256),
    newName: z.string().min(1).max(256),
  }),
  [IPC.BookmarkFolderDelete]: z.string().min(1).max(256),

  [IPC.ReadingListGet]: z.undefined().optional(),
  [IPC.ReadingListAdd]: z.object({
    url: SafeUrl,
    title: z.string().min(1).max(2048),
    favicon: z.string().max(8192).nullable().optional(),
  }),
  [IPC.ReadingListUpdate]: z.object({
    id: z.number().int().positive(),
    status: z.number().int().min(0).max(1),
  }),
  [IPC.ReadingListRemove]: SafeUrl,


  // Task Manager
  [IPC.TaskManagerGetStats]: z.undefined().optional(),
  [IPC.TaskManagerEndTask]: z.string().min(1),
  [IPC.OpenTaskManager]: z.undefined().optional(),

  [IPC.TabGroupsGet]: z.undefined().optional(),
  [IPC.TabGroupUpsert]: z.object({
    id: z.string().min(1).max(128),
    title: z.string().max(256),
    color: z.string().max(64),
    collapsed: z.boolean(),
  }),
  [IPC.TabGroupDelete]: z.string().min(1).max(128),

  [IPC.ShortcutsGet]: z.undefined().optional(),
  [IPC.ShortcutUpdate]: z.object({
    action: z.string().min(1).max(128),
    key: z.string().min(1).max(64),
  }),
  [IPC.ShortcutsReset]: z.undefined().optional(),

  [IPC.SyncStart]: z.undefined().optional(),

  [IPC.DownloadsGet]: z.undefined().optional(),
  [IPC.DownloadCancel]: z.number().int().positive(),
  [IPC.DownloadOpen]: z.number().int().positive(),
  [IPC.DownloadShowInFolder]: z.number().int().positive(),
  [IPC.DownloadClear]: z.undefined().optional(),
  [IPC.DownloadRemove]: z.number().int().positive(),
  [IPC.DownloadPause]: z.number().int().positive(),
  [IPC.DownloadResume]: z.number().int().positive(),

  // Session & Profiles
  [IPC.SessionSaveTabs]: z.array(z.object({
    id: z.string(),
    windowId: z.string(),
    url: z.string().max(8192),
    title: z.string().max(2048),
    favicon: z.string().max(8192).nullable().optional(),
    isActive: z.boolean(),
    isPinned: z.boolean().optional(),
    groupId: z.string().nullable().optional(),
    orderIndex: z.number().int(),
  })),
  [IPC.SessionGetTabs]: z.undefined().optional(),
  [IPC.ProfileSwitch]: z.string().min(1).max(128),
  [IPC.ProfileDelete]: z.string().min(1).max(128),
  [IPC.NewIncognitoWindow]: z.undefined().optional(),

  // Overlay
  [IPC.SetOverlayState]: z.object({
    windowId: z.string(),
    state: z.object({
      rightOffset: z.number().optional(),
      topOffset: z.number().optional(),
      hideViews: z.boolean().optional(),
    }),
  }),

  // Extensions
  [IPC.ExtensionsLoad]: z.string().min(1).max(4096),
  [IPC.ExtensionsGetAll]: z.undefined().optional(),
  [IPC.ExtensionsRemove]: z.string().min(1).max(256),
  [IPC.ExtensionsSetEnabled]: z.object({
    extensionId: z.string().min(1).max(256),
    enabled: z.boolean(),
  }),
  [IPC.ExtensionsInstallFromUrl]: z.string().url().max(8192).refine(
    (url) => url.startsWith('https://'),
    'Extension downloads must use HTTPS'
  ),
  [IPC.ExtensionsGetPinned]: z.undefined().optional(),
  [IPC.ExtensionsSetPinned]: z.object({
    extensionId: z.string().min(1).max(256),
    pinned: z.boolean(),
  }),
  [IPC.ExtensionOpenPopup]: z.string().min(1).max(256),

  // Site permissions & safe browsing
  [IPC.GetSitePermissions]: z.object({
    origin: z.string().min(1).max(8192),
  }),
  [IPC.GetSitePermissionsAll]: z.undefined().optional(),
  [IPC.SetSitePermission]: z.object({
    origin: z.string().min(1).max(8192),
    permission: z.string().min(1).max(128),
    setting: z.enum(['allow', 'block', 'ask']),
  }),
  [IPC.DeleteOriginPermissions]: z.object({
    origin: z.string().min(1).max(8192),
  }),
  [IPC.BypassSafeBrowsing]: z.string().uuid(),
  [IPC.SearchByImage]: z.string().max(10_000_000),
  [IPC.MediaStateGetCurrent]: z.undefined().optional(),

  [IPC.SettingsGet]: z.undefined().optional(),
  [IPC.SettingsSet]: z.object({
    key: z.string().min(1).max(128),
    // Value is anything serializable; size-bound to 64KB to prevent giant blobs.
    value: z.any().refine((val) => {
      try {
        const str = JSON.stringify(val);
        return str.length < 65536;
      } catch {
        return false;
      }
    }, 'Settings value too large or not serializable'),
  }),
  [IPC.SettingsReset]: z.undefined().optional(),
  [IPC.PickDownloadLocation]: z.string(),

  [IPC.OmniboxSuggest]: SafeQuery,

  [IPC.OpenFolder]: z.string().min(1).max(4096),
  [IPC.CookiesGetAll]: z.object({
    domain: z.string().min(1).max(512).optional(),
    name: z.string().min(1).max(512).optional(),
  }).optional(),
  [IPC.CookiesSet]: z.object({
    url: z.string().url().max(8192),
    name: z.string().min(1).max(512),
    value: z.string().max(16384),
    domain: z.string().min(1).max(512).optional(),
    path: z.string().min(1).max(2048).optional(),
    secure: z.boolean().optional(),
    httpOnly: z.boolean().optional(),
    expirationDate: z.number().positive().optional(),
    sameSite: z.enum(['unspecified', 'no_restriction', 'lax', 'strict']).optional(),
  }),
  [IPC.CookiesRemove]: z.object({
    url: z.string().url().max(8192),
    name: z.string().min(1).max(512),
  }),
  [IPC.CookiesRemoveDomain]: z.string().min(1).max(512),
  [IPC.CookiesClearAll]: z.undefined().optional(),

  [IPC.TerminalStart]: z.object({
    windowId: z.string(),
    tabId: TabId,
    shell: z.enum(['default', 'cmd', 'powershell', 'bash']).optional(),
    cwd: z.string().max(4096).optional(),
    cols: z.number().int().min(1).max(1000).optional(),
    rows: z.number().int().min(1).max(1000).optional(),
  }),
  [IPC.TerminalInput]: z.object({
    tabId: TabId,
    // Terminal input is bytes — keep it bounded but generous.
    data: z.string().max(65536),
  }),
  [IPC.TerminalStop]: TabId,
  [IPC.TerminalResize]: z.object({
    tabId: TabId,
    cols: z.number().int().min(1).max(1000),
    rows: z.number().int().min(1).max(1000),
  }),
  [IPC.ToggleMemoryPopup]: z.object({
    windowId: z.string(),
    rectBottom: z.number(),
    tabsData: z.record(z.string(), z.string()),
  }),
  [IPC.ToggleToolbarPopup]: z.object({
    windowId: z.string(),
    name: z.enum(['media', 'browser-menu', 'memory', 'profile', 'extensions', 'downloads']),
    anchor: z.object({
      top: z.number(),
      right: z.number(),
      bottom: z.number(),
      left: z.number(),
    }),
    width: z.number().int().positive().max(1200),
    height: z.number().int().positive().max(1200),
    extras: z.record(z.string(), z.string()).optional(),
  }),

  // Password Manager
  [IPC.PasswordsGetAll]: z.undefined().optional(),
  [IPC.PasswordsGetForUrl]: z.object({ url: z.string().min(1).max(8192) }),
  [IPC.PasswordsSave]: z.object({
    origin: z.string().min(1).max(2048),
    actionUrl: z.string().min(1).max(8192),
    usernameElement: z.string().max(1024),
    passwordElement: z.string().max(1024),
    usernameValue: z.string().max(4096),
    passwordValue: z.string().min(1).max(4096),
    displayName: z.string().max(2048),
    avatarUrl: z.string().max(8192),
  }),
  [IPC.PasswordsUpdate]: z.object({
    id: z.number().int().positive(),
    usernameValue: z.string().max(4096).optional(),
    passwordValue: z.string().min(1).max(4096).optional(),
    displayName: z.string().max(2048).optional(),
  }),
  [IPC.PasswordsDelete]: z.number().int().positive(),
  [IPC.PasswordsSearch]: z.object({ query: z.string().max(4096) }),
  [IPC.PasswordsGenerate]: z.undefined().optional(),
  [IPC.PasswordsReveal]: z.number().int().positive(),

  // Media controls
  [IPC.MediaAction]: z.object({
    tabId: z.string().uuid(),
    action: z.enum([
      'play',
      'pause',
      'previoustrack',
      'nexttrack',
      'seekto',
      'seekforward',
      'seekbackward',
      'stop',
      'pip',
    ]),
    seekTime: z.number().optional(),
  }),
  [IPC.Print]: TabId,
  [IPC.RestoreClosedTab]: z.string(),
  [IPC.GetPageSource]: z.object({ tabId: TabId, url: z.string().optional() }),

  // Page Translation
  [IPC.TranslateText]: z.object({
    text: z.string().min(1).max(1_000_000),
    targetLanguage: z.string().min(2).max(10),
    provider: z.enum(['google', 'libre']).optional(),
    apiKey: z.string().max(4096).optional(),
    libreUrl: z.string().max(4096).optional(),
  }),
  [IPC.TranslateGetLanguages]: z.undefined().optional(),
  [IPC.TranslatePage]: z.object({
    tabId: z.string().uuid(),
    targetLang: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'Must be a valid language code like "en" or "pt-BR"'),
  }),

  // Cast / Media Router
  [IPC.CastStartDiscovery]: z.undefined().optional(),
  [IPC.CastStopDiscovery]: z.undefined().optional(),
  [IPC.CastGetDevices]: z.undefined().optional(),
  [IPC.CastLaunchApp]: z.object({
    deviceId: z.string().min(1).max(2048),
    appName: z.string().min(1).max(256),
    payload: z.string().optional(),
  }),

  // Passkeys & WebAuthn
  [IPC.PasskeysGetAll]: z.undefined().optional(),
  [IPC.PasskeysDelete]: z.number().int().positive(),
  [IPC.WebAuthnCreate]: z.object({
    rpId: z.string().min(1).max(2048),
    userId: z.string().max(4096),
    userName: z.string().max(1024),
    userDisplayName: z.string().max(1024),
    alg: z.number().int().optional(),
  }),
  [IPC.WebAuthnGet]: z.object({
    rpId: z.string().min(1).max(2048),
    challenge: z.string().max(4096),
    credentialIds: z.array(z.string().max(4096)).optional(),
    clientDataJSON: z.string().max(65536),
  }),
  [IPC.PasskeysSaveConfirm]: z.object({
    windowId: z.string(),
    txId: z.string().uuid(),
    confirm: z.boolean(),
    useNative: z.boolean().optional(),
  }),
  [IPC.PasskeysSelectConfirm]: z.object({
    windowId: z.string(),
    txId: z.string().uuid(),
    credentialId: z.string().max(4096).nullable(),
  }),

  // Autofill (Addresses & Payments)
  [IPC.AutofillGetAddresses]: z.undefined().optional(),
  [IPC.AutofillSaveAddress]: z.object({
    id: z.number().int().positive().optional(),
    fullName: z.string().max(512).default(''),
    company: z.string().max(512).default(''),
    streetAddress: z.string().max(1024).default(''),
    city: z.string().max(512).default(''),
    state: z.string().max(512).default(''),
    zipCode: z.string().max(128).default(''),
    country: z.string().max(256).default(''),
    phone: z.string().max(128).default(''),
    email: z.string().max(512).default(''),
  }),
  [IPC.AutofillDeleteAddress]: z.number().int().positive(),

  [IPC.AutofillGetPaymentMethods]: z.undefined().optional(),
  [IPC.AutofillSavePaymentMethod]: z.object({
    id: z.number().int().positive().optional(),
    cardholderName: z.string().max(512).default(''),
    realCardNumber: z.string().min(1).max(128),
    expirationMonth: z.number().int().min(1).max(12),
    expirationYear: z.number().int().min(2000).max(2100),
    realCvc: z.string().max(32).default(''),
    nickname: z.string().max(256).default(''),
  }),
  [IPC.AutofillDeletePaymentMethod]: z.number().int().positive(),

  [IPC.AutofillAddressSaveConfirm]: z.object({
    windowId: z.string(),
    confirm: z.boolean(),
  }),
  [IPC.AutofillPaymentSaveConfirm]: z.object({
    windowId: z.string(),
    confirm: z.boolean(),
  }),
  [IPC.AutofillGetDecryptedPayment]: z.number().int().positive(),
  [IPC.InstallPWA]: z.object({
    url: SafeUrl,
    title: z.string().min(1).max(2048),
    favicon: z.string().max(8192).nullable().optional(),
  }),
  [IPC.ShowPwaInstallPrompt]: z.object({
    windowId: z.string(),
    url: SafeUrl,
    title: z.string().min(1).max(2048),
    favicon: z.string().max(8192).nullable().optional(),
  }),

  [IPC.KillProcess]: z.number().int().positive(),

  [IPC.PrivacyStats]: z.undefined().optional(),
  [IPC.ClearBrowsingData]: z.object({
    history: z.boolean().optional(),
    cookies: z.boolean().optional(),
    cache: z.boolean().optional(),
    passwords: z.boolean().optional(),
    timeRange: z.enum(['hour', 'day', 'week', 'month', 'all']).optional(),
    sinceMs: z.number().optional(),
  }).optional(),
  [IPC.ClearCache]: z.undefined().optional(),
  [IPC.SetSplitView]: z.object({
    windowId: z.string(),
    primaryTabId: TabId,
    secondaryTabId: TabId.nullable(),
  }),
  [IPC.GenerateAIResponse]: z.object({
    query: z.string().max(65536),
    config: z.object({
      provider: z.enum(['openai', 'anthropic']),
      apiKey: z.string().max(4096).optional(),
      model: z.string().max(256).optional(),
    }),
  }),
  [IPC.TestAIConnection]: z.object({
    provider: z.enum(['openai', 'anthropic']),
    apiKey: z.string().max(4096).optional(),
    model: z.string().max(256).optional(),
  }),
  [IPC.FetchHtml]: SafeUrl,
  // Data Import
  [IPC.ImportFromChrome]: z.object({
    types: z.array(z.enum(['bookmarks', 'history', 'passwords'])).min(1).max(3),
  }),
  // Updates
  [IPC.CheckForUpdates]: z.undefined().optional(),
  [IPC.DownloadUpdate]: z.undefined().optional(),
  [IPC.InstallUpdate]: z.undefined().optional(),
  // Google OAuth
  [IPC.GoogleSignIn]: z.undefined().optional(),
  [IPC.GoogleSignOut]: z.undefined().optional(),
  [IPC.GoogleGetAccount]: z.undefined().optional(),
  [IPC.GoogleGetSyncStatus]: z.undefined().optional(),
  // Spellcheck
  [IPC.SpellcheckSetLanguages]: z.array(z.string().min(2).max(20)).max(10),
  [IPC.SpellcheckGetLanguages]: z.undefined().optional(),
  // DevTools
  [IPC.DevToolsAttach]: z.string().uuid(),
  [IPC.DevToolsDetach]: z.string().uuid(),
  [IPC.DevToolsSend]: z.object({
    tabId: z.string().uuid(),
    method: z.string().min(1).max(256),
    params: z.any().optional(),
  }),
  // Chrome Web Store
  [IPC.WebStoreSearch]: z.string().max(1024),
  [IPC.WebStoreGetDetails]: z.string().max(256),
  [IPC.WebStoreGetFeatured]: z.undefined().optional(),
  [IPC.WebStoreGetByCategory]: z.string().max(128),
  [IPC.WebStoreInstall]: z.object({
    id: z.string().min(1).max(256),
    name: z.string().max(1024),
  }),

  // Fire-and-forget channels from sandboxed preload (no IPC constant)
  'bv-pw:form-submitted': z.object({
    action: z.string().max(8192),
    origin: z.string().max(2048),
    usernameName: z.string().max(1024),
    usernameValue: z.string().max(4096),
    passwordName: z.string().max(1024),
    passwordValue: z.string().max(4096),
    displayName: z.string().max(2048),
    avatarUrl: z.string().max(8192),
  }),
  'autofill:form-submitted': z.object({
    type: z.enum(['address', 'payment']),
    data: z.any(), // further validated at handler level
  }),

  // Diagnostics — renderer-forwarded error reports.
  [IPC.LogRendererError]: z.object({
    kind: z.string().max(64),
    message: z.string().max(4096),
    stack: z.string().max(16384).optional(),
  }),

  // ---- Coverage backfill: schemas for previously-unvalidated handled channels ----
  [IPC.TabTearOut]: z.object({ tabId: TabId, windowId: z.string() }),
  [IPC.GetTabsForWindow]: z.string().optional(),
  [IPC.TabGetThumbnail]: TabId,
  [IPC.GetAllTabs]: z.undefined().optional(),

  [IPC.PwaFetchManifest]: z.object({ url: SafeUrl }),
  [IPC.PwaInstall]: z.object({ manifest: z.any(), origin: z.string().max(2048) }),
  [IPC.PwaUninstall]: z.object({ id: z.string().max(256) }),
  [IPC.PwaLaunch]: z.object({ id: z.string().max(256) }),
  [IPC.PwaGetAll]: z.undefined().optional(),
  [IPC.PwaGet]: z.object({ id: z.string().max(256) }),

  [IPC.BookmarksExportHtml]: z.undefined().optional(),
  [IPC.BookmarksImportHtml]: z.undefined().optional(),
  [IPC.BookmarksExportJson]: z.undefined().optional(),
  [IPC.BookmarksImportJson]: z.undefined().optional(),
  [IPC.HistoryExportJson]: z.undefined().optional(),
  [IPC.HistoryImportJson]: z.undefined().optional(),

  [IPC.GetSecurityDiagnostics]: z.undefined().optional(),
  [IPC.AuthenticateOS]: z.string().max(512),
  [IPC.PasswordsExport]: z.undefined().optional(),
  [IPC.PasswordsImport]: z.undefined().optional(),

  [IPC.CookiePolicyGetMode]: z.undefined().optional(),
  [IPC.CookiePolicySetMode]: z.object({ mode: z.string().max(64) }),
  [IPC.CookiePolicyGetExceptions]: z.undefined().optional(),
  [IPC.CookiePolicyAddException]: z.object({ origin: z.string().max(2048), setting: z.string().max(64) }),
  [IPC.CookiePolicyRemoveException]: z.object({ origin: z.string().max(2048) }),
  [IPC.CookiePolicyGetDecisionLog]: z.object({ limit: z.number().int().min(0).max(10000).optional() }).optional(),

  [IPC.ExtensionGetDiagnostics]: z.undefined().optional(),
  [IPC.ExtensionGetErrors]: z.object({ extensionId: z.string().max(256) }),
  [IPC.ExtensionSetStorage]: z.object({ extensionId: z.string().max(256), key: z.string().max(1024), value: z.any() }),
  [IPC.ExtensionGetStorage]: z.object({ extensionId: z.string().max(256), key: z.string().max(1024) }),

  [IPC.SafeBrowsingGetDiagnostics]: z.undefined().optional(),
  [IPC.SafeBrowsingSetMode]: z.object({ mode: z.string().max(64) }),
  [IPC.SafeBrowsingUpdateThreats]: z.undefined().optional(),
  [IPC.SafeBrowsingClearBypasses]: z.undefined().optional(),

  [IPC.IdentityGetMode]: z.undefined().optional(),
  [IPC.IdentitySetMode]: z.object({ mode: z.string().max(64) }),
  [IPC.IdentityGetProfile]: z.undefined().optional(),
  [IPC.IdentitySetCustomProfile]: z.object({ profile: z.any() }),
  [IPC.IdentityGetDiagnostics]: z.undefined().optional(),
  [IPC.IdentityGetSiteOverrides]: z.undefined().optional(),
  [IPC.IdentityAddSiteOverride]: z.object({ hostname: z.string().max(2048), profile: z.any() }),
  [IPC.IdentityRemoveSiteOverride]: z.object({ hostname: z.string().max(2048) }),

  [IPC.AdblockGetDiagnostics]: z.undefined().optional(),
  [IPC.AdblockGetBlockedRequests]: z.object({ limit: z.number().int().min(0).max(10000).optional() }).optional(),
  [IPC.AdblockSetBlockingMode]: z.object({ mode: z.string().max(64) }),
  [IPC.AdblockGetSiteExceptions]: z.undefined().optional(),
  [IPC.AdblockSetSiteException]: z.object({ profileId: z.string().max(256), origin: z.string().max(2048) }),
  [IPC.AdblockRemoveSiteException]: z.object({ profileId: z.string().max(256), origin: z.string().max(2048) }),
  [IPC.AdblockGetFilterLists]: z.undefined().optional(),
  [IPC.AdblockToggleFilterList]: z.object({ id: z.string().max(256), enabled: z.boolean() }),
  [IPC.AdblockAddRemoteFilterList]: z.object({ id: z.string().max(256), name: z.string().max(512), url: SafeUrl }),

  [IPC.GetMediaCapabilities]: z.undefined().optional(),

  [IPC.SyncStatus]: z.undefined().optional(),
  [IPC.SyncGetDevices]: z.undefined().optional(),
  [IPC.SyncRevokeDevice]: z.string().max(256),
  [IPC.SyncGetDeltaState]: z.undefined().optional(),
  [IPC.SyncGetPendingChanges]: z.undefined().optional(),
  [IPC.SyncForceDeltaSync]: z.undefined().optional(),
  [IPC.SyncCompactJournal]: z.undefined().optional(),

  [IPC.HardwareSelectDevice]: z.object({ requestId: z.string().max(256), deviceId: z.string().max(256).nullable() }),
  [IPC.HardwareCancelChooser]: z.object({ requestId: z.string().max(256) }),

  [IPC.SetCaretBrowsing]: z.boolean(),
  [IPC.GetCaretBrowsing]: z.undefined().optional(),
} as const;

// ---------------------------------------------------------------------------
// Rate limiter — per channel, token bucket per renderer frame
// ---------------------------------------------------------------------------

interface Bucket {
  tokens: number;
  lastRefill: number;
}

interface RateLimitConfig {
  /** Tokens per second. */
  rate: number;
  /** Max burst (tokens in a full bucket). */
  burst: number;
}

/**
 * Sensible per-channel limits.
 * Most channels are user-driven so generous burst is fine; high-frequency
 * ones (omnibox suggestions during typing) get more tokens.
 */
function configFor(channel: string): RateLimitConfig {
  switch (channel) {
    case IPC.OmniboxSuggest:
    case IPC.HistorySearch:
    case IPC.BookmarkSearch:
      return { rate: 30, burst: 60 };
    case IPC.ShellHeight:
    case IPC.ShellLeftOffset:
      return { rate: 60, burst: 120 };
    case IPC.SettingsSet:
      return { rate: 20, burst: 40 };
    case IPC.SetZoom:
    case IPC.FindInPage:
      return { rate: 30, burst: 60 };
    case IPC.TabCreate:
    case IPC.TabClose:
    case IPC.TabSwitch:
    case IPC.Navigate:
      return { rate: 20, burst: 40 };
    default:
      return { rate: 15, burst: 30 };
  }
}

const buckets = new Map<string, Bucket>();

const MAX_BUCKETS = 500;
const BUCKET_PRUNE_INTERVAL_MS = 60_000;

function consume(key: string, cfg: RateLimitConfig): boolean {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) {
    // Prune stale buckets when the map grows too large
    if (buckets.size > MAX_BUCKETS) pruneStaleBuckets();
    b = { tokens: cfg.burst, lastRefill: now };
    buckets.set(key, b);
  }
  // Refill
  const elapsed = (now - b.lastRefill) / 1000;
  b.tokens = Math.min(cfg.burst, b.tokens + elapsed * cfg.rate);
  b.lastRefill = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

let _lastPrune = 0;
function pruneStaleBuckets(): void {
  const now = Date.now();
  if (now - _lastPrune < BUCKET_PRUNE_INTERVAL_MS) return;
  _lastPrune = now;
  for (const [key, b] of buckets) {
    // Remove buckets that haven't been touched in 10 minutes
    if (now - b.lastRefill > 600_000) {
      buckets.delete(key);
    }
  }
}

// ---------------------------------------------------------------------------
// Public wrapper
// ---------------------------------------------------------------------------

class IpcValidationError extends Error {
  constructor(channel: string) {
    super(`Invalid IPC payload for ${channel}`);
    this.name = 'IpcValidationError';
  }
}

class IpcRateLimitError extends Error {
  constructor(channel: string) {
    super(`Rate limit exceeded for ${channel}`);
    this.name = 'IpcRateLimitError';
  }
}

/**
 * Drop-in replacement for `ipcMain.on` that validates payloads and rate-limits
 * for fire-and-forget IPC channels. If validation fails or rate is exceeded,
 * the event is silently dropped.
 */
export function safeOn<TPayload>(
  channel: string,
  handler: (event: IpcMainEvent, payload: TPayload) => void,
): void {
  const schema = (Schemas as Record<string, ZodTypeAny | undefined>)[channel];
  const cfg = configFor(channel);

  // Check if ipcMain is available (only in Electron main process)
  if (!ipcMain || typeof ipcMain.on !== 'function') {
    if (process.versions.electron) {
      console.error('[ipc-guard] ipcMain.on is not available. This code must run in Electron main process.');
    }
    return;
  }

  ipcMain.on(channel, (event, raw) => {
    const senderUrl = event.senderFrame?.url ?? '';
    if (senderUrl && !isTrustedFrame(senderUrl)) return;

    const key = `${event.sender.id}:${channel}`;
    if (!consume(key, cfg)) return;

    let payload: TPayload = raw as TPayload;
    if (schema) {
      const parsed = schema.safeParse(raw);
      if (!parsed.success) return;
      payload = parsed.data as TPayload;
    }

    handler(event, payload);
  });
}

/**
 * Drop-in replacement for `ipcMain.handle` that validates payloads and rate-limits.
 * If validation fails or rate is exceeded, the call rejects without invoking the handler.
 */
export function safeHandle<TPayload, TResult>(
  channel: string,
  handler: (event: IpcMainInvokeEvent, payload: TPayload) => TResult | Promise<TResult>,
): void {
  const schema = (Schemas as Record<string, ZodTypeAny | undefined>)[channel];
  const cfg = configFor(channel);

  // Check if ipcMain is available (only in Electron main process)
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    if (process.versions.electron) {
      console.error('[ipc-guard] ipcMain.handle is not available. This code must run in Electron main process.');
    }
    return;
  }

  ipcMain.handle(channel, async (event, raw) => {
    // 1. Origin guard — only accept from frames whose top-level frame is our own.
    //    BrowserView contents have a different webContents.id; main window's id
    //    is what we trust. Senders that are BrowserView (web pages) cannot reach
    //    these handlers because the preload bridge is only on the main window.
    //    But a defense-in-depth check: reject if sender has a non-empty URL that
    //    isn't ours.
    const senderUrl = event.senderFrame?.url ?? '';
    if (senderUrl && !isTrustedFrame(senderUrl)) {
      // Untrusted origin tried to invoke. Drop silently.
      return;
    }

    // 2. Rate limit per (sender, channel)
    const key = `${event.sender.id}:${channel}`;
    if (!consume(key, cfg)) {
      throw new IpcRateLimitError(channel);
    }

    // 3. Validate
    let payload: TPayload = raw as TPayload;
    if (schema) {
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        // Don't leak schema details back to renderer
        throw new IpcValidationError(channel);
      }
      payload = parsed.data as TPayload;
    }

    return handler(event, payload);
  });
}

/**
 * Trust check for IPC senderFrame URL.
 * In dev, the renderer is at http://localhost:5173. In prod, it's a file:// URL
 * pointing to our packaged app.
 */
function isTrustedFrame(url: string): boolean {
  if (url.startsWith('http://localhost:5173')) return true;
  if (url.startsWith('http://127.0.0.1:5173')) return true;
  if (url.startsWith('file://')) return true;
  // about:blank can appear during initial load
  if (url === 'about:blank' || url === '') return true;
  return false;
}
