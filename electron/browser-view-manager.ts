import { BrowserWindow, BrowserView, clipboard, Menu, MenuItem, type WebContents } from 'electron';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { isInternalUrl } from './utils/url-utils';
import { isMaliciousUrlSync, isBypassed } from './security/safe-browsing';
import { addHistoryEntry } from './db/history';

import { getAllSettings } from './db/settings';
import { getPasswordsForOrigin, findMatchingPassword } from './db/passwords';
import { blockReasonForBrowserViewNav } from './security/url-policy';
import { isGoogleAuthUrl } from './security/google-auth';
import { IPC, type TabUpdatedEvent, type NavStateEvent, type TabSleepStateChangedEvent, type PrivacyStatsResult } from '../shared/ipc-types';
import type { Tab } from '../shared/tab-types';
import { getAdblockEngine } from './adblock';

const MIN_UI_HEIGHT = 36;
const DEFAULT_SLEEP_TIMEOUT_MS = 10 * 60 * 1000;

export interface TabRecord {
  windowId: string;
  view: BrowserView | null;
  asleep: boolean;
  pinned: boolean;
  lastActiveAt: number;
  snapshotUrl: string;
  snapshotTitle: string;
  snapshotFavicon: string | null;
  sleepReason: 'manual' | 'timeout' | 'memory' | 'crash' | 'security' | null;
  sleepTimer: ReturnType<typeof setTimeout> | null;
  htmlFullScreen: boolean;
  blockedCount: number;
  isPrivate: boolean;
}

interface WindowState {
  uiHeight: number;
  uiLeftOffset: number;
  hideViews: boolean;
  overlayOffsetRight: number;
  overlayOffsetTop: number;
  isAnimatingUiOffset: boolean;
  animThrottleTimer: ReturnType<typeof setTimeout> | null;
  didForceWindowFullScreen: boolean;
  splitTabId: string | null;
}

type SleepReason = 'manual' | 'timeout' | 'memory' | 'crash' | 'security';
type ClosedTabEntry = { url: string; title: string; favicon: string | null };

const TAB_WEB_PREFERENCES = {
  preload: path.join(__dirname, 'bv-preload.js'),
  contextIsolation: true,
  sandbox: false,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  webSecurity: true,
  allowRunningInsecureContent: false,
  experimentalFeatures: false,
  webviewTag: false,
  plugins: true,
  backgroundThrottling: true,
  autoplayPolicy: 'document-user-activation-required' as const,
};

const INTERSTITIAL_WEB_PREFERENCES = {
  ...TAB_WEB_PREFERENCES,
  preload: path.join(__dirname, 'interstitial-preload.js'),
};

function attachAuthPopupSecurity(win: BrowserWindow): void {
  const guard = (event: Electron.Event, url: string) => {
    const reason = blockReasonForBrowserViewNav(url, win.webContents.getURL());
    if (reason) {
      console.warn(`[security] blocked auth popup navigation (${reason}):`, url);
      event.preventDefault();
    }
  };

  win.webContents.on('will-navigate', guard);
  win.webContents.on('will-redirect', guard);
  win.webContents.setWindowOpenHandler(({ url }) => {
    const reason = blockReasonForBrowserViewNav(url, win.webContents.getURL());
    if (reason) {
      console.warn(`[security] blocked auth popup window.open (${reason}):`, url);
      return { action: 'deny' };
    }
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        parent: win,
        modal: false,
        show: true,
        webPreferences: {
          session: win.webContents.session,
          contextIsolation: true,
          nodeIntegration: false,
          nodeIntegrationInWorker: false,
          nodeIntegrationInSubFrames: false,
          sandbox: false,
          webSecurity: true,
          allowRunningInsecureContent: false,
          webviewTag: false,
          plugins: true,
        },
      },
    };
  });
}

export class BrowserViewManager {
  private tabs: Map<string, TabRecord> = new Map();
  private activeTabIds: Map<string, string | null> = new Map(); // windowId -> tabId
  private windowStates: Map<string, WindowState> = new Map(); // windowId -> WindowState
  private tabThumbnails: Map<string, string> = new Map(); // tabId -> DataURL
  
  private sleepEnabled: boolean = true;
  private sleepTimeoutMs: number = DEFAULT_SLEEP_TIMEOUT_MS;
  private htmlFullScreenTabId: string | null = null;
  private viewBoundsCache: WeakMap<BrowserView, Electron.Rectangle> = new WeakMap();
  private closedTabsStack: ClosedTabEntry[] = [];
  private closingAll = false;
  private blockedCountsByDomain: Map<string, number> = new Map();
  private blockedByHour: number[] = Array(24).fill(0);
  private lastHourUpdate = Math.floor(Date.now() / 3600000);

  constructor() {
    // Listen for window creation/destruction to manage states?
    // Actually handled via IPC or manual calls from main.ts
  }

  private getWindowState(windowId: string): WindowState {
      let state = this.windowStates.get(windowId);
      if (!state) {
          state = {
              uiHeight: 88,
              uiLeftOffset: 0,
              hideViews: false,
              overlayOffsetRight: 0,
              overlayOffsetTop: 0,
              isAnimatingUiOffset: false,
              animThrottleTimer: null,
              didForceWindowFullScreen: false,
              splitTabId: null,
          };
          this.windowStates.set(windowId, state);
      }
      return state;
  }

  private getWindow(windowId: string): BrowserWindow | undefined {
      // Find the window by the custom ID we attached in main.ts
      return BrowserWindow.getAllWindows().find(w => (w as any).windowId === windowId);
  }

  public getTabIdForWebContents(wc: WebContents): string | undefined {
    for (const [id, rec] of this.tabs.entries()) {
      if (rec.view && rec.view.webContents === wc) return id;
    }
    return undefined;
  }

  async captureTabThumbnail(tabId: string): Promise<void> {
    const rec = this.tabs.get(tabId);
    if (!rec?.view || rec.asleep || rec.view.webContents.isDestroyed()) return;

    try {
      // Capture a snapshot of the page for hover previews
      const image = await rec.view.webContents.capturePage();
      if (!image.isEmpty()) {
        const dataUrl = image.resize({ width: 240 }).toDataURL();
        this.tabThumbnails.set(tabId, dataUrl);
      }
    } catch (err) {
      // Ignore capture errors (e.g. if navigation happens mid-capture)
    }
  }

  getTabThumbnail(tabId: string): string | null {
    return this.tabThumbnails.get(tabId) || null;
  }

  // ---------------- UI bounds ----------------

  setUiHeight(windowId: string, height: number): void {
    const state = this.getWindowState(windowId);
    const next = Math.max(MIN_UI_HEIGHT, Math.round(height));
    if (next === state.uiHeight) return;
    state.uiHeight = next;
    this.updateActiveBounds(windowId);
  }

  setUiLeftOffset(windowId: string, offset: number): void {
    const state = this.getWindowState(windowId);
    const next = Math.max(0, Math.round(offset));
    if (next === state.uiLeftOffset) return;
    state.uiLeftOffset = next;

    // Disable setAutoResize ONCE at the start of animation, not per-frame.
    // Per-frame toggling forces the Chromium compositor to recalculate layout
    // on every IPC call, causing visible flicker on content-heavy websites.
    if (!state.isAnimatingUiOffset) {
      state.isAnimatingUiOffset = true;
      this._setAutoResizeForWindow(windowId, false);
    }

    if (state.animThrottleTimer) clearTimeout(state.animThrottleTimer);
    state.animThrottleTimer = setTimeout(() => {
      state.isAnimatingUiOffset = false;
      // Re-enable setAutoResize ONCE at the end of animation so the
      // BrowserView tracks window resizes again after the sidebar settles.
      this._setAutoResizeForWindow(windowId, true);
      this.updateActiveBounds(windowId);
    }, 300);

    this.updateActiveBounds(windowId);
  }

  /** Apply setAutoResize to the active (foreground) BrowserView for a window. */
  private _setAutoResizeForWindow(windowId: string, enabled: boolean): void {
    const activeTabId = this.activeTabIds.get(windowId);
    if (!activeTabId) return;
    const rec = this.tabs.get(activeTabId);
    if (!rec?.view || rec.view.webContents.isDestroyed()) return;
    // Only toggle if current value differs to avoid redundant native calls.
    rec.view.setAutoResize({ width: enabled, height: enabled });
  }

  setOverlayState(windowId: string, state: { hideViews?: boolean; rightOffset?: number; topOffset?: number }): void {
    const ws = this.getWindowState(windowId);
    if (state.hideViews !== undefined) ws.hideViews = state.hideViews;
    if (state.rightOffset !== undefined) ws.overlayOffsetRight = state.rightOffset;
    if (state.topOffset !== undefined) ws.overlayOffsetTop = state.topOffset;
    this.updateActiveBounds(windowId);
  }

  // ---------------- Lookup helpers ----------------

  getActiveTabId(windowId: string): string | null {
    return this.activeTabIds.get(windowId) || null;
  }

  getView(tabId: string): BrowserView | undefined {
    return this.tabs.get(tabId)?.view ?? undefined;
  }

  getTabRecord(tabId: string): TabRecord | undefined {
    return this.tabs.get(tabId);
  }

  hasTab(tabId: string): boolean {
    return this.tabs.has(tabId);
  }

  isAsleep(tabId: string): boolean {
    return this.tabs.get(tabId)?.asleep ?? false;
  }

  getAllViews(): Map<string, BrowserView> {
    const out = new Map<string, BrowserView>();
    for (const [tabId, rec] of this.tabs) {
      if (rec.view && !rec.asleep) {
        out.set(tabId, rec.view);
      }
    }
    return out;
  }

  getTabCount(): number {
    return this.tabs.size;
  }

  getAsleepCount(): number {
    let n = 0;
    for (const rec of this.tabs.values()) {
      if (rec.asleep) n++;
    }
    return n;
  }

  // ---------------- Sleep policy setters ----------------

  setSleepEnabled(enabled: boolean): void {
    this.sleepEnabled = enabled;
    if (!enabled) {
      for (const rec of this.tabs.values()) {
        this.clearSleepTimer(rec);
      }
    } else {
      for (const [tabId, rec] of this.tabs) {
        if (this.shouldArmSleepTimer(tabId, rec)) {
          this.armSleepTimer(tabId);
        }
      }
    }
  }

  setSleepTimeoutMinutes(min: number): void {
    const ms = Math.max(1, Math.round(min)) * 60 * 1000;
    if (ms === this.sleepTimeoutMs) return;
    this.sleepTimeoutMs = ms;
    for (const [tabId, rec] of this.tabs) {
      if (rec.sleepTimer) {
        this.clearSleepTimer(rec);
        if (this.shouldArmSleepTimer(tabId, rec)) {
          this.armSleepTimer(tabId);
        }
      }
    }
  }

  setPinned(tabId: string, pinned: boolean): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    rec.pinned = pinned;
    if (pinned) {
      this.clearSleepTimer(rec);
    } else if (this.shouldArmSleepTimer(tabId, rec)) {
      this.armSleepTimer(tabId);
    }
  }

  setMuted(tabId: string, muted: boolean): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.setAudioMuted(muted);
      this.emitTabUpdated(tabId, { muted });
    }
  }

  mediaAction(tabId: string, action: string, seekTime?: number): void {
    const view = this.getView(tabId);
    if (!view || view.webContents.isDestroyed()) return;
    view.webContents.executeJavaScript(
      `window.bvMedia?.performAction(${JSON.stringify(action)}, ${seekTime ?? null})`
    ).catch(() => {});
  }

  findTabByWebContentsId(wcId: number): string | null {
    for (const [tabId, rec] of this.tabs) {
      try {
        if (rec.view && !rec.view.webContents.isDestroyed() && rec.view.webContents.id === wcId) {
          return tabId;
        }
      } catch {}
    }
    return null;
  }

  private emitMediaState(tabId: string, playing: boolean): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    const win = this.getWindow(rec.windowId);
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.MediaState, {
        tabId,
        windowId: rec.windowId,
        playing,
        metadata: null,
        position: null,
        favicon: rec.snapshotFavicon,
        tabTitle: rec.snapshotTitle,
      });
    }
  }

  // ---------------- LRU discard candidate selection ----------------

  getDiscardCandidates(): string[] {
    const candidates: { id: string; lastActiveAt: number }[] = [];
    for (const [tabId, rec] of this.tabs) {
      if (rec.asleep) continue;
      if (rec.pinned) continue;
      if (tabId === this.activeTabIds.get(rec.windowId)) continue;
      if (!rec.view || rec.view.webContents.isDestroyed()) continue;
      candidates.push({ id: tabId, lastActiveAt: rec.lastActiveAt });
    }
    candidates.sort((a, b) => a.lastActiveAt - b.lastActiveAt);
    return candidates.map((c) => c.id);
  }

  // ---------------- Interstitials (Crashes & Security) ----------------

  private handleRendererCrash(tabId: string, reason: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;

    if (rec.htmlFullScreen) this.leaveHtmlFullScreen(tabId);
    this.clearSleepTimer(rec);
    
    // The old view is dead. Remove it.
    this.safeRemoveBrowserView(tabId);
    if (rec.view) {
        this.safeDestroyView(tabId);
        rec.view = null;
    }

    rec.asleep = true;
    rec.sleepReason = 'crash';
    this.emitSleepStateChanged(tabId, true, 'crash');
    this.emitTabUpdated(tabId, { asleep: true, sleepReason: 'crash', loading: false });

    // If active, show the "Aw, Snap!" page immediately
    if (this.activeTabIds.get(rec.windowId) === tabId) {
      this.showInterstitial(tabId, 'aw-snap', `reason=${reason}`);
    }
  }

  private loadSafeBrowsingInterstitial(tabId: string, targetUrl: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;

    rec.asleep = true;
    rec.sleepReason = 'security';
    this.emitSleepStateChanged(tabId, true, 'security');
    this.emitTabUpdated(tabId, { asleep: true, sleepReason: 'security', loading: false });

    if (this.activeTabIds.get(rec.windowId) === tabId) {
        this.showInterstitial(tabId, 'safe-browsing', `target=${encodeURIComponent(targetUrl)}`);
    }
  }

  private loadHttpsOnlyInterstitial(tabId: string, targetUrl: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;

    rec.asleep = true;
    rec.sleepReason = 'security';
    this.emitSleepStateChanged(tabId, true, 'security');
    this.emitTabUpdated(tabId, { asleep: true, sleepReason: 'security', loading: false });

    if (this.activeTabIds.get(rec.windowId) === tabId) {
        this.showInterstitial(tabId, 'https-only', `target=${encodeURIComponent(targetUrl)}`);
    }
  }

  private showInterstitial(tabId: string, type: 'aw-snap' | 'safe-browsing' | 'https-only', query: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;

    // Create a temporary view for the interstitial
    const win = this.getWindow(rec.windowId);
    const profileId = (win as any)?.profileId || 'default';
    const targetSession = win ? win.webContents.session : undefined;
    const view = this.makeBrowserView(profileId, targetSession, true); // Use interstitial preferences
    rec.view = view;
    this.attachListeners(tabId, view, profileId);

    const filePath = path.join(__dirname, '..', 'public', 'interstitials', `${type}.html`);
    const url = `file://${filePath}?${query}`;
    
    view.webContents.loadURL(url).catch(err => {
        console.error(`Failed to load interstitial ${type}:`, err);
    });

    // Attach it to the window
    if (win && !win.isDestroyed()) {
        win.addBrowserView(view);
        this.updateBoundsForTab(tabId);
    }
  }

  public proceedFromSecurityWarning(tabId: string, url: string): void {
      const rec = this.tabs.get(tabId);
      if (!rec) return;
      
      // We'll trust the safe-browsing.ts bypass logic hereafter
      this.wakeTab(tabId);
      this.navigateView(tabId, url);
  }

  public proceedFromHttpsOnlyWarning(tabId: string, url: string): void {
      const rec = this.tabs.get(tabId);
      if (!rec) return;
      
      this.wakeTab(tabId);
      this.navigateView(tabId, url);
  }

  // ---------------- Tab lifecycle ----------------

  createView(windowId: string, url?: string, background = false, requestedTabId?: string): { tabId: string; isInternal: boolean } {
    const tabId = requestedTabId || randomUUID();
    const targetUrl = url || 'chrome://newtab';
    const internal = isInternalUrl(targetUrl);
    
    const win = this.getWindow(windowId);
    const profileId = (win as any)?.profileId || 'default';
    const targetSession = win ? win.webContents.session : undefined;
    const view = this.makeBrowserView(profileId, targetSession);
    
    const record: TabRecord = {
      windowId,
      view,
      asleep: false,
      pinned: false,
      lastActiveAt: Date.now(),
      snapshotUrl: targetUrl,
      snapshotTitle: 'New Tab',
      snapshotFavicon: null,
      sleepReason: null,
      sleepTimer: null,
      htmlFullScreen: false,
      blockedCount: 0,
      isPrivate: win ? (win as any).isIncognito === true : false,
    };
    this.tabs.set(tabId, record);
    this.attachListeners(tabId, view, profileId);
    
    const shouldLoadUrl = !internal || targetUrl.startsWith('chrome://pdf');
    if (shouldLoadUrl) {
      const settings = getAllSettings(profileId);
      let loadUrl = targetUrl;
      if (targetUrl.startsWith('chrome://pdf')) {
        try {
          const parsed = new URL(targetUrl);
          loadUrl = parsed.searchParams.get('url') || targetUrl;
        } catch {}
      }
      if (settings.httpsOnlyMode && loadUrl.startsWith('http://')) {
        loadUrl = loadUrl.replace('http://', 'https://');
      }
      view.webContents.loadURL(loadUrl).catch((err) => console.error('createView loadURL failed:', err));
    }
    
    if (!background) {
      this.activateView(windowId, tabId);
    } else {
      this.hideView(view);
      if (this.shouldArmSleepTimer(tabId, record)) {
        this.armSleepTimer(tabId);
      }
    }
    return { tabId, isInternal: internal };
  }

  activateView(windowId: string, tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    
    // Ensure tab belongs to this window (or support cross-window activation?)
    // For now, assume it belongs to windowId passed.
    rec.windowId = windowId;

    if (rec.asleep) {
      this.wakeTab(tabId);
    }
    const view = rec.view;
    if (!view) return;

    const win = this.getWindow(windowId);
    if (!win) return;

    const ws = this.getWindowState(windowId);
    if (ws.splitTabId === tabId) {
      ws.splitTabId = null;
    }

    const alreadyAttached = win.getBrowserViews().includes(view);
    const currentActiveId = this.activeTabIds.get(windowId);

    const url = rec.snapshotUrl || view.webContents.getURL();
    const isInternal = isInternalUrl(url) || !url;

    if (currentActiveId === tabId && alreadyAttached) {
      if (isInternal) {
        this.hideView(view);
      } else {
        win.setTopBrowserView(view);
        this.updateBoundsForTab(tabId);
      }
      return;
    }

    if (!view.webContents.isDestroyed()) {
      view.webContents.setBackgroundThrottling(false);
    }
    
    if (!isInternal) {
      if (!alreadyAttached) {
        win.addBrowserView(view);
      } else {
        win.setTopBrowserView(view);
      }
      this.updateBoundsForTab(tabId);
    } else {
      this.hideView(view);
    }

    if (currentActiveId && currentActiveId !== tabId) {
      // Only capture thumbnail if the tab was active for >2 seconds (avoids jank on rapid switching)
      const prevRec = this.tabs.get(currentActiveId);
      if (prevRec && Date.now() - prevRec.lastActiveAt > 2000) {
        this.captureTabThumbnail(currentActiveId).catch(() => {});
      }

      const prev = this.tabs.get(currentActiveId);
      if (prev?.htmlFullScreen) this.leaveHtmlFullScreen(currentActiveId);
      if (prev?.view && !prev.view.webContents.isDestroyed()) {
        prev.view.webContents.setBackgroundThrottling(true);
        this.hideView(prev.view);
      }
      if (prev && this.shouldArmSleepTimer(currentActiveId, prev)) {
        this.armSleepTimer(currentActiveId);
      }
    }

    this.activeTabIds.set(windowId, tabId);
    rec.lastActiveAt = Date.now();
    this.clearSleepTimer(rec);
  }

  closeView(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    this.clearSleepTimer(rec);
    const view = rec.view;
    this.tabThumbnails.delete(tabId);
    if (view && !view.webContents.isDestroyed()) {
      const url = view.webContents.getURL();
      const title = view.webContents.getTitle();
      if (url && !isInternalUrl(url)) rec.snapshotUrl = url;
      if (title) rec.snapshotTitle = title;
    }
    if (view) {
      if (rec.htmlFullScreen) this.leaveHtmlFullScreen(tabId);
      this.safeDestroyView(tabId);
    }
    if (!this.closingAll && this.shouldStoreClosedTab(rec.snapshotUrl)) {
      this.closedTabsStack.push({
        url: rec.snapshotUrl,
        title: rec.snapshotTitle || 'New Tab',
        favicon: rec.snapshotFavicon,
      });
      if (this.closedTabsStack.length > 50) {
        this.closedTabsStack.shift();
      }
    }
    this.tabs.delete(tabId);
    const windowId = rec.windowId;
    if (this.activeTabIds.get(windowId) === tabId) {
      this.activeTabIds.set(windowId, null);
    }
  }

  closeAll(): void {
    this.closingAll = true;
    try {
      for (const tabId of Array.from(this.tabs.keys())) {
        this.closeView(tabId);
      }
      this.windowStates.clear();
      this.activeTabIds.clear();
      this.closedTabsStack = [];
    } finally {
      this.closingAll = false;
    }
  }

  closeTabsForWindow(windowId: string): void {
    for (const [tabId, rec] of this.tabs) {
      if (rec.windowId === windowId) {
        this.closeView(tabId);
      }
    }
    this.windowStates.delete(windowId);
    this.activeTabIds.delete(windowId);
  }

  // ---------------- Sleep / wake ----------------

  sleepTab(tabId: string, reason: SleepReason = 'manual', force = false): boolean {
    const rec = this.tabs.get(tabId);
    if (!rec || rec.asleep) return false;
    if (!force && tabId === this.activeTabIds.get(rec.windowId)) return false;
    if (!rec.view) return false;
    
    try {
      const wc = rec.view.webContents;
      if (!wc.isDestroyed()) {
        const url = wc.getURL();
        if (url && !isInternalUrl(url)) rec.snapshotUrl = url;
        const title = wc.getTitle();
        if (title) rec.snapshotTitle = title;
      }
    } catch { /* ignore */ }

    this.clearSleepTimer(rec);
    if (rec.htmlFullScreen) this.leaveHtmlFullScreen(tabId);
    
    this.safeDestroyView(tabId);
    rec.view = null;
    rec.asleep = true;
    rec.sleepReason = reason;
    
    this.emitSleepStateChanged(tabId, true, reason);
    this.emitTabUpdated(tabId, {
      asleep: true,
      sleepReason: reason,
      title: rec.snapshotTitle,
      favicon: rec.snapshotFavicon,
      url: rec.snapshotUrl,
      loading: false,
    });
    return true;
  }

  wakeTab(tabId: string): boolean {
    const rec = this.tabs.get(tabId);
    if (!rec || !rec.asleep) return false;
    
    const win = this.getWindow(rec.windowId);
    const profileId = (win as any)?.profileId || 'default';
    const targetSession = win ? win.webContents.session : undefined;
    const view = this.makeBrowserView(profileId, targetSession);
    
    rec.view = view;
    rec.asleep = false;
    rec.sleepReason = null;
    rec.lastActiveAt = Date.now();
    rec.htmlFullScreen = false;
    this.attachListeners(tabId, view, profileId);
    const targetUrl = rec.snapshotUrl;
    if (targetUrl && !isInternalUrl(targetUrl) && targetUrl !== 'about:blank') {
      view.webContents.loadURL(targetUrl).catch((err) => console.error('wake loadURL failed:', err));
    }
    this.emitSleepStateChanged(tabId, false);
    this.emitTabUpdated(tabId, {
      asleep: false,
      loading: !isInternalUrl(targetUrl),
      url: targetUrl,
    });
    this.emitNavState(tabId, view.webContents);
    return true;
  }

  // ---------------- Navigation passthroughs ----------------

  navigateView(tabId: string, url: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    rec.snapshotUrl = url;
    if (rec.asleep) {
      return;
    }
    const view = rec.view;
    if (!view) return;
    if (isInternalUrl(url)) {
      if (url.startsWith('chrome://pdf')) {
        rec.snapshotUrl = url;
        try {
          const parsed = new URL(url);
          const pdfUrl = parsed.searchParams.get('url');
          if (pdfUrl) {
            view.webContents.loadURL(pdfUrl).catch((err) => console.error('load pdf url failed:', err));
            this.updateBoundsForTab(tabId);
            return;
          }
        } catch (err) {
          console.error('Failed to parse pdf URL:', err);
        }
      }
      this.hideView(view);
      this.emitTabUpdated(tabId, { url, loading: false });
      return;
    }
    const reason = blockReasonForBrowserViewNav(url, undefined, true);
    if (reason) {
      console.warn(`[security] navigateView blocked (${reason}):`, url);
      return;
    }

    if (isMaliciousUrlSync(url) && !isBypassed(url)) {
      console.warn(`[security] navigateView malicious site blocked:`, url);
      this.loadSafeBrowsingInterstitial(tabId, url);
      return;
    }

    const win = this.getWindow(rec.windowId);
    const profileId = (win as any)?.profileId || 'default';
    const settings = getAllSettings(profileId);
    let targetUrl = url;
    if (settings.httpsOnlyMode && targetUrl.startsWith('http://')) {
      targetUrl = targetUrl.replace('http://', 'https://');
    }
    rec.snapshotUrl = targetUrl;

    if (this.activeTabIds.get(rec.windowId) === tabId) {
      this.hideView(view);
    }
    view.webContents.loadURL(targetUrl).catch((err) => console.error('loadURL failed:', err));
  }

  goBack(tabId: string): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed() && view.webContents.canGoBack()) {
      view.webContents.goBack();
    }
  }

  goForward(tabId: string): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed() && view.webContents.canGoForward()) {
      view.webContents.goForward();
    }
  }

  reload(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    if (rec.asleep) {
      this.wakeTab(tabId);
      if (this.activeTabIds.get(rec.windowId) === tabId) this.activateView(rec.windowId, tabId);
      return;
    }
    if (rec.view && !rec.view.webContents.isDestroyed()) {
      const wc = rec.view.webContents;
      const cur = wc.getURL();
      // If we're on a blank page or haven't committed yet, refresh by forcing loadURL
      if (!cur || cur === 'about:blank') {
        wc.loadURL(rec.snapshotUrl || 'chrome://newtab').catch((err) => console.error('reload fallback loadURL failed:', err));
      } else {
        wc.reload();
      }
    }
  }

  hardReload(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    if (rec.asleep) {
      this.wakeTab(tabId);
      if (this.activeTabIds.get(rec.windowId) === tabId) this.activateView(rec.windowId, tabId);
      return;
    }
    if (rec.view && !rec.view.webContents.isDestroyed()) {
      const wc = rec.view.webContents;
      const cur = wc.getURL();
      // If we're on a blank page or haven't committed yet, refresh by forcing loadURL
      if (!cur || cur === 'about:blank') {
        wc.loadURL(rec.snapshotUrl || 'chrome://newtab').catch((err) => console.error('hardReload fallback loadURL failed:', err));
      } else {
        wc.reloadIgnoringCache();
      }
    }
  }

  stop(tabId: string): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.stop();
    }
  }

  setZoom(tabId: string, factor: number): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.setZoomFactor(factor);
    }
  }

  openDevTools(tabId: string): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed() && !view.webContents.isDevToolsOpened()) {
      view.webContents.openDevTools({ mode: 'detach' });
    }
  }

  print(tabId: string): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.print();
    }
  }

  restoreClosedTab(windowId: string): { tabId: string; url: string; title: string; favicon: string | null } | null {
    const closed = this.closedTabsStack.pop();
    if (!closed) return null;
    const result = this.createView(windowId, closed.url);
    return {
      tabId: result.tabId,
      url: closed.url,
      title: closed.title,
      favicon: closed.favicon,
    };
  }

  private shouldStoreClosedTab(url: string): boolean {
    return Boolean(url && !url.startsWith('chrome://newtab') && url !== 'about:blank');
  }

  findInPage(tabId: string, query: string, forward: boolean, findNext: boolean, matchCase = false): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed() && query) {
      view.webContents.findInPage(query, { forward, findNext, matchCase });
    }
  }

  stopFindInPage(tabId: string): void {
    const view = this.getView(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.stopFindInPage('clearSelection');
    }
  }

  // ---------------- private: BrowserView construction ----------------

  private makeBrowserView(profileId: string, targetSession?: Electron.Session, isInterstitial = false): BrowserView {
    const settings = getAllSettings(profileId);
    const basePrefs = isInterstitial ? INTERSTITIAL_WEB_PREFERENCES : TAB_WEB_PREFERENCES;
    const fontSizes = {
      small: 13,
      medium: 16,
      large: 20,
      xlarge: 24,
    };
    const defaultFontSize = fontSizes[settings.fontSize] || 16;
    const view = new BrowserView({ 
      webPreferences: { 
        ...basePrefs,
        session: targetSession,
        defaultFontSize,
        defaultMonospaceFontSize: defaultFontSize - 3,
        additionalArguments: [
          `--fingerprinting-protection=${settings.fingerprintingProtection}`
        ]
      } 
    });
    view.setBackgroundColor('#202124');
    return view;
  }

  private safeRemoveBrowserView(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec || !rec.view) return;
    const win = this.getWindow(rec.windowId);
    if (!win || win.isDestroyed()) return;
    try {
      if (win.getBrowserViews().includes(rec.view)) {
        win.removeBrowserView(rec.view);
      }
    } catch (err) {
      console.error(`[BrowserViewManager] Failed to remove view for tab ${tabId}:`, err);
    }
  }

  private safeDestroyView(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec || !rec.view) return;
    const view = rec.view;
    this.safeRemoveBrowserView(tabId);
    try {
      const wc = view.webContents;
      if (wc && !wc.isDestroyed()) {
        // Remove all listeners to prevent leaks, then close
        wc.removeAllListeners();
        wc.close();
      }
    } catch (err) {
      console.warn('safeDestroyView: close threw, ignoring:', err);
    }
  }

  public isIncognitoWindow(windowId: string): boolean {
    const win = this.getWindow(windowId);
    return win ? (win as any).isIncognito === true : false;
  }

  private serializeTab(tabId: string, rec: TabRecord): Tab {
    const url = rec.snapshotUrl || (rec.view ? rec.view.webContents.getURL() : '');
    const title = rec.view ? rec.view.webContents.getTitle() : rec.snapshotTitle;
    return {
      id: tabId,
      windowId: rec.windowId,
      url: url || 'chrome://newtab',
      title: title || 'New Tab',
      favicon: rec.snapshotFavicon,
      loading: rec.view ? rec.view.webContents.isLoading() : false,
      canGoBack: rec.view ? rec.view.webContents.canGoBack() : false,
      canGoForward: rec.view ? rec.view.webContents.canGoForward() : false,
      zoomFactor: rec.view ? rec.view.webContents.getZoomFactor() : 1,
      isInternal: isInternalUrl(url || 'chrome://newtab'),
      asleep: rec.asleep,
      sleepReason: rec.sleepReason || undefined,
      pinned: rec.pinned,
      blockedCount: rec.blockedCount,
      isPrivate: rec.isPrivate,
    };
  }

  public getTabsForWindow(windowId: string): Tab[] {
    const result: Tab[] = [];
    for (const [tabId, rec] of this.tabs) {
      if (rec.windowId === windowId) {
        result.push(this.serializeTab(tabId, rec));
      }
    }
    return result;
  }

  public getAllTabs(): Tab[] {
    const result: Tab[] = [];
    for (const [tabId, rec] of this.tabs) {
      result.push(this.serializeTab(tabId, rec));
    }
    return result;
  }

  public applySettingsToAllTabs(profileId: string): void {
    const settings = getAllSettings(profileId);
    const fontSizes = {
      small: 13,
      medium: 16,
      large: 20,
      xlarge: 24,
    };
    const size = fontSizes[settings.fontSize] || 16;
    const zoom = settings.pageZoom ?? 1.0;

    for (const [_, rec] of this.tabs) {
      const win = this.getWindow(rec.windowId);
      const pid = win ? (win as any).profileId || 'default' : 'default';
      if (pid !== profileId) continue;

      if (rec.view && !rec.view.webContents.isDestroyed()) {
        const wc = rec.view.webContents;
        try {
          if (typeof wc.setZoomFactor === 'function') {
            wc.setZoomFactor(zoom);
          }
          if (typeof wc.insertCSS === 'function') {
            wc.insertCSS(`
              html {
                --browser-default-font-size: ${size}px;
              }
            `, { cssOrigin: 'user' }).catch(() => {});
          }
        } catch (err) {
          console.error(`Failed to apply settings to tab:`, err);
        }
      }
    }
  }

  public tearOutTab(tabId: string, sourceWindowId: string): string {
    const rec = this.tabs.get(tabId);
    if (!rec) throw new Error('Tab not found');

    const oldWin = this.getWindow(sourceWindowId);
    if (oldWin && !oldWin.isDestroyed() && rec.view) {
      try {
        oldWin.removeBrowserView(rec.view);
      } catch (err) {
        console.warn('tearOutTab: oldWin.removeBrowserView failed:', err);
      }
    }

    const newWindowId = randomUUID();
    rec.windowId = newWindowId;
    this.activeTabIds.set(newWindowId, tabId);
    return newWindowId;
  }

  // ---------------- private: bounds ----------------

  /**
   * Apply native bounds AND keep viewBoundsCache in sync. Routing every
   * setBounds through here is essential: the cache is used to skip redundant
   * setBounds, so a setBounds that bypasses the cache (e.g. hiding to 0x0)
   * leaves stale bounds that make the NEXT show a no-op → blank view.
   */
  private setViewBounds(view: BrowserView, bounds: Electron.Rectangle): void {
    view.setBounds(bounds);
    this.viewBoundsCache.set(view, bounds);
  }

  private hideView(view: BrowserView): void {
    if (view.webContents.isDestroyed()) return;

    // Find the record for this view to detach it from its window
    let record: TabRecord | undefined;
    for (const r of this.tabs.values()) {
      if (r.view === view) {
        record = r;
        break;
      }
    }
    if (record) {
      const win = this.getWindow(record.windowId);
      if (win && !win.isDestroyed()) {
        try {
          if (win.getBrowserViews().includes(view)) {
            win.removeBrowserView(view);
          }
        } catch (err) {
          console.error('[BrowserViewManager] hideView: failed to remove view:', err);
        }
      }
    }

    this.setViewBounds(view, { x: 0, y: 0, width: 0, height: 0 });
    view.setAutoResize({ width: false, height: false });
  }

  private updateBoundsForTab(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec || !rec.view) return;
    const view = rec.view;
    if (view.webContents.isDestroyed()) return;
    
    const win = this.getWindow(rec.windowId);
    if (!win || win.isDestroyed()) return;

    const [winWidth, winHeight] = win.getContentSize();
    const ws = this.getWindowState(rec.windowId);

    const isPwa = (win as any).isPwa === true;
    const isInternal = (isInternalUrl(rec.snapshotUrl) && !rec.snapshotUrl.startsWith('chrome://pdf')) || !rec.snapshotUrl;

    if (isInternal && !rec.htmlFullScreen && !isPwa) {
      this.hideView(view);
      return;
    }

    if (rec.htmlFullScreen || isPwa) {
      if (!win.getBrowserViews().includes(view)) {
        win.addBrowserView(view);
      }
      this.setViewBounds(view, { x: 0, y: 0, width: winWidth, height: winHeight });
      view.setAutoResize({ width: true, height: true });
      return;
    }
    
    if (ws.hideViews) {
      this.hideView(view);
      return;
    }
    
    if (!win.getBrowserViews().includes(view)) {
      win.addBrowserView(view);
    }
    
    let x = ws.uiLeftOffset;
    let width = Math.max(0, winWidth - ws.uiLeftOffset - ws.overlayOffsetRight);
    let y = ws.uiHeight + ws.overlayOffsetTop;
    let height = Math.max(0, winHeight - ws.uiHeight - ws.overlayOffsetTop);

    if (rec.snapshotUrl.startsWith('chrome://pdf')) {
      y += 48;
      height = Math.max(0, height - 48);
    }
    
    if (ws.splitTabId) {
      const activeTabId = this.activeTabIds.get(rec.windowId);
      const halfWidth = Math.floor(width / 2);
      if (tabId === activeTabId) {
        width = halfWidth;
      } else if (tabId === ws.splitTabId) {
        x = ws.uiLeftOffset + halfWidth;
        width = width - halfWidth;
      }
    }

    const newBounds = { x, y, width, height };
    const oldBounds = this.viewBoundsCache.get(view);

    if (!oldBounds || oldBounds.x !== x || oldBounds.y !== y || oldBounds.width !== width || oldBounds.height !== height) {
      this.setViewBounds(view, newBounds);
    }
    // NOTE: setAutoResize is managed at animation start/end by _setAutoResizeForWindow,
    // NOT toggled here on every frame. This prevents per-frame compositor flushes.
  }

  public updateActiveBounds(windowId: string): void {
    const activeTabId = this.activeTabIds.get(windowId);
    if (!activeTabId) return;
    const rec = this.tabs.get(activeTabId);
    if (!rec || !rec.view) return;
    if (rec.view.webContents.isDestroyed()) return;
    
    const win = this.getWindow(windowId);
    const isPwa = win && (win as any).isPwa === true;

    if (rec.htmlFullScreen || isPwa) {
      this.updateBoundsForTab(activeTabId);
      return;
    }
    
    const isInternal = (isInternalUrl(rec.snapshotUrl) && !rec.snapshotUrl.startsWith('chrome://pdf')) || !rec.snapshotUrl;
    if (isInternal) {
      this.hideView(rec.view);
    } else {
      this.updateBoundsForTab(activeTabId);
    }

    const ws = this.getWindowState(windowId);
    if (ws.splitTabId) {
      const secRec = this.tabs.get(ws.splitTabId);
      if (secRec && secRec.view && !secRec.view.webContents.isDestroyed()) {
        const isSecInternal = (isInternalUrl(secRec.snapshotUrl) && !secRec.snapshotUrl.startsWith('chrome://pdf')) || !secRec.snapshotUrl;
        if (isSecInternal) {
          this.hideView(secRec.view);
        } else {
          this.updateBoundsForTab(ws.splitTabId);
        }
      }
    }
  }

  public setSplitView(windowId: string, primaryTabId: string, secondaryTabId: string | null): void {
    const ws = this.getWindowState(windowId);
    
    if (ws.splitTabId && ws.splitTabId !== secondaryTabId) {
      this.safeRemoveBrowserView(ws.splitTabId);
    }
    
    ws.splitTabId = secondaryTabId;
    
    if (secondaryTabId) {
      const secRec = this.tabs.get(secondaryTabId);
      if (secRec && secRec.view) {
        if (secRec.asleep) {
          this.wakeTab(secondaryTabId);
        }
        const win = this.getWindow(windowId);
        if (win && !win.getBrowserViews().includes(secRec.view)) {
          win.addBrowserView(secRec.view);
        }
      }
    }
    
    this.updateBoundsForTab(primaryTabId);
    if (secondaryTabId) {
      this.updateBoundsForTab(secondaryTabId);
    }
  }

  // ---------------- private: HTML fullscreen ----------------

  private enterHtmlFullScreen(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec || !rec.view) return;
    rec.htmlFullScreen = true;
    
    const win = this.getWindow(rec.windowId);
    const ws = this.getWindowState(rec.windowId);
    
    if (win && !win.isDestroyed() && !win.isFullScreen()) {
      try {
        win.setFullScreen(true);
        ws.didForceWindowFullScreen = true;
      } catch { /* ignore */ }
    }
    this.updateBoundsForTab(tabId);
  }

  private leaveHtmlFullScreen(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    rec.htmlFullScreen = false;
    
    const win = this.getWindow(rec.windowId);
    const ws = this.getWindowState(rec.windowId);

    if (ws.didForceWindowFullScreen && win && !win.isDestroyed()) {
      try {
        win.setFullScreen(false);
      } catch { /* ignore */ }
      ws.didForceWindowFullScreen = false;
    }
    this.updateBoundsForTab(tabId);
  }

  // ---------------- private: sleep timers ----------------

  private shouldArmSleepTimer(tabId: string, rec: TabRecord): boolean {
    if (!this.sleepEnabled) return false;
    if (rec.asleep) return false;
    if (rec.pinned) return false;
    if (tabId === this.activeTabIds.get(rec.windowId)) return false;
    if (!rec.view || rec.view.webContents.isDestroyed()) return false;
    return true;
  }

  private armSleepTimer(tabId: string): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    this.clearSleepTimer(rec);
    rec.sleepTimer = setTimeout(() => {
      const cur = this.tabs.get(tabId);
      if (!cur) return;
      if (cur.asleep || cur.pinned || tabId === this.activeTabIds.get(cur.windowId)) return;
      this.sleepTab(tabId, 'timeout');
    }, this.sleepTimeoutMs);
    if (rec.sleepTimer && typeof rec.sleepTimer.unref === 'function') {
      rec.sleepTimer.unref();
    }
  }

  private clearSleepTimer(rec: TabRecord): void {
    if (rec.sleepTimer) {
      clearTimeout(rec.sleepTimer);
      rec.sleepTimer = null;
    }
  }

  // ---------------- private: event emission ----------------

  private emitTabUpdated(tabId: string, data: Partial<TabUpdatedEvent>): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    const win = this.getWindow(rec.windowId);
    if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.TabUpdated, {
          tabId,
          windowId: rec.windowId,
          isPrivate: rec.isPrivate,
          blockedCount: rec.blockedCount,
          ...data
        });
    }
  }

  public incrementBlockedCount(webContentsId: number): void {
    for (const [tabId, rec] of this.tabs) {
      if (rec.view && !rec.view.webContents.isDestroyed() && rec.view.webContents.id === webContentsId) {
        rec.blockedCount = (rec.blockedCount || 0) + 1;
        this.emitTabUpdated(tabId, { blockedCount: rec.blockedCount });
        break;
      }
    }
  }

  public incrementBlockedDomain(domain: string): void {
    this.updateBlockedHour();
    const d = domain.toLowerCase();
    this.blockedCountsByDomain.set(d, (this.blockedCountsByDomain.get(d) ?? 0) + 1);
    this.blockedByHour[23]++;
    // Cap map size to prevent memory leaks in long sessions
    if (this.blockedCountsByDomain.size > 1000) {
      // Evict the lowest-count entries
      const entries = [...this.blockedCountsByDomain.entries()].sort((a, b) => a[1] - b[1]);
      const toRemove = entries.slice(0, entries.length - 1000);
      for (const [key] of toRemove) {
        this.blockedCountsByDomain.delete(key);
      }
    }
  }

  private updateBlockedHour(): void {
    const nowHour = Math.floor(Date.now() / 3600000);
    const diff = nowHour - this.lastHourUpdate;
    if (diff > 0) {
      for (let i = 0; i < Math.min(diff, 24); i++) {
        this.blockedByHour.shift();
        this.blockedByHour.push(0);
      }
      this.lastHourUpdate = nowHour;
    }
  }

  public getPrivacyStats(): PrivacyStatsResult {
    this.updateBlockedHour();
    const totalBlocked = [...this.blockedCountsByDomain.values()].reduce((a, b) => a + b, 0);
    const topDomains = [...this.blockedCountsByDomain.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([domain, count]) => ({ domain, count }));

    return {
      totalBlocked,
      topDomains,
      blockedLast24h: [...this.blockedByHour],
    };
  }

  private async emitNavState(tabId: string, wc: WebContents): Promise<void> {
    const rec = this.tabs.get(tabId);
    if (!rec || wc.isDestroyed()) return;
    const win = this.getWindow(rec.windowId);
    if (win && !win.isDestroyed()) {
        const event: NavStateEvent = {
          tabId,
          windowId: rec.windowId,
          url: wc.getURL(),
          canGoBack: wc.canGoBack(),
          canGoForward: wc.canGoForward(),
        };

        // Capture TLS certificate metadata for transparency
        if (event.url.startsWith('https://')) {
          try {
            const cert = await (wc as any).getCertificate();
            if (cert) {
              event.certificate = {
                subjectName: cert.subjectName,
                issuerName: cert.issuerName,
                validFrom: cert.validFrom,
                validTo: cert.validTo,
                fingerprint: cert.fingerprint,
                serialNumber: cert.serialNumber,
              };
            }
          } catch { /* ignore: certificate might not be available yet */ }
        }

        win.webContents.send(IPC.NavState, event);
    }
  }

  private emitSleepStateChanged(tabId: string, asleep: boolean, reason?: SleepReason): void {
    const rec = this.tabs.get(tabId);
    if (!rec) return;
    const win = this.getWindow(rec.windowId);
    if (win && !win.isDestroyed()) {
        const event: TabSleepStateChangedEvent = { tabId, windowId: rec.windowId, asleep, reason };
        win.webContents.send(IPC.TabSleepStateChanged, event);
    }
  }

  // ---------------- private: WebContents wiring ----------------

  private async tryAutoFill(tabId: string, view: BrowserView, pageUrl: string): Promise<void> {
    try {
      const rec = this.tabs.get(tabId);
      const win = rec ? this.getWindow(rec.windowId) : null;
      const profileId = (win as any)?.profileId || 'default';
      const settings = getAllSettings(profileId);
      if (!settings.passwordAutoSignIn) return;
      const hostname = new URL(pageUrl).hostname;
      const saved = getPasswordsForOrigin(profileId, hostname);
      if (!saved.length) return;
      const cred = findMatchingPassword(profileId, hostname);
      if (!cred) return;
      const forms: Array<{
        action: string;
        usernameName: string;
        usernameId: string;
        passwordName: string;
        passwordId: string;
        isSignup: boolean;
      }> = await view.webContents.executeJavaScript('window.bvPw?.detectPasswordForms()');
      if (!forms || !forms.length) return;
      // Send credentials via IPC to the sandboxed preload rather than injecting
      // them as string literals into the page's JavaScript heap.
      for (const form of forms) {
        view.webContents.send('bv-pw:fill-credentials', {
          usernameValue: cred.usernameValue,
          passwordValue: cred.password,
          usernameElement: form.usernameName,
          passwordElement: form.passwordName,
        });
      }
    } catch {
      // Silently ignore — page may not have bvPw or forms
    }
  }

  private attachListeners(tabId: string, view: BrowserView, profileId: string): void {
    const wc = view.webContents;

    const applyInitialSettings = () => {
      try {
        const settings = getAllSettings(profileId);
        const zoom = settings.pageZoom ?? 1.0;
        if (typeof wc.setZoomFactor === 'function') {
          wc.setZoomFactor(zoom);
        }

        const fontSizes = {
          small: 13,
          medium: 16,
          large: 20,
          xlarge: 24,
        };
        const size = fontSizes[settings.fontSize] || 16;
        if (typeof wc.insertCSS === 'function') {
          wc.insertCSS(`
            html {
              --browser-default-font-size: ${size}px;
            }
          `, { cssOrigin: 'user' }).catch(e => console.warn('[CSS Injection] Failed:', e));
          
          // Cosmetic Filtering via AdblockEngine
          try {
            const { isAdblockingEnabledForWebContents } = require('./security/session-policy');
            if (isAdblockingEnabledForWebContents(profileId, wc.id)) {
              const { getAdblockEngine } = require('./adblock');
              const hostname = (() => { try { return new URL(wc.getURL()).hostname; } catch { return ''; } })();
              if (hostname) {
                const result = getAdblockEngine().getCosmeticCss(hostname);
                if (result.css) {
                  wc.insertCSS(result.css, { cssOrigin: 'user' }).catch(() => {});
                }
              }
            }
          } catch (e) {
            console.error('Failed to inject cosmetic filters', e);
          }
        }
      } catch (err) {
        console.error('Failed to apply initial settings to view:', err);
      }
    };

    applyInitialSettings();
    
    wc.on('did-start-loading', () => {
      const rec = this.tabs.get(tabId);
      if (rec) {
        rec.blockedCount = 0;
      }
      this.emitTabUpdated(tabId, { loading: true, blockedCount: 0 });
    });
    wc.on('did-stop-loading', () => {
      const url = wc.getURL();
      const title = wc.getTitle();
      const rec = this.tabs.get(tabId);
      if (rec) {
        if (url && !isInternalUrl(url)) rec.snapshotUrl = url;
        if (title) rec.snapshotTitle = title;
      }
      this.emitTabUpdated(tabId, { loading: false, url, title });
      if (url && !isInternalUrl(url) && url !== 'about:blank') {
        const isIncognito = rec ? this.isIncognitoWindow(rec.windowId) : false;
        if (!isIncognito) {
          try {
            addHistoryEntry(profileId, url, title || url, null);
          } catch (err) {
            console.error('history insert failed', err);
          }
        }
        const ws = rec ? this.getWindowState(rec.windowId) : null;
        if (this.activeTabIds.get(rec?.windowId || '') === tabId && ws && !ws.hideViews && !rec?.htmlFullScreen) {
          this.updateBoundsForTab(tabId);
        }
        // Auto-fill password forms on page load
        this.tryAutoFill(tabId, view, url);
      }
    });

    wc.on('page-title-updated', (_e, title) => {
      const rec = this.tabs.get(tabId);
      if (rec && title) rec.snapshotTitle = title;
      this.emitTabUpdated(tabId, { title });
    });

    wc.on('page-favicon-updated', (_e, favicons) => {
      const rec = this.tabs.get(tabId);
      const fav = favicons && favicons[0] ? favicons[0] : null;
      if (rec && fav) rec.snapshotFavicon = fav;
      if (fav) this.emitTabUpdated(tabId, { favicon: fav });
    });

    // Track audible state so the tab strip can show a speaker icon when a
    // tab is making sound (matches Chrome's tab UI).
    wc.on('-audio-state-changed' as 'audio-state-changed', (...args: unknown[]) => {
      // Electron emits this event with either (audible: boolean) or
      // ({ audible: boolean }) depending on version — handle both shapes.
      const arg = args[0] as boolean | { audible?: boolean } | undefined;
      const audible = typeof arg === 'boolean' ? arg : Boolean(arg?.audible);
      this.emitTabUpdated(tabId, { audible });
    });

    const reapplySettings = () => {
      this.emitNavState(tabId, wc);
      applyInitialSettings();
      // Inject cosmetic ad filters
      try {
        const settings = getAllSettings(profileId || 'default');
        if (settings.adBlockingEnabled) {
          const url = wc.getURL();
          if (url && !url.startsWith('chrome://') && !url.startsWith('devtools://')) {
            const hostname = new URL(url).hostname.toLowerCase();
            const cosmetic = getAdblockEngine().getCosmeticCss(hostname);
            if (cosmetic.css) {
              wc.insertCSS(cosmetic.css, { cssOrigin: 'user' }).catch(e => console.warn('[CSS Injection] Failed:', e));
            }
          }
        }
      } catch { /* invalid URL or closed webContents */ }
    };
    wc.on('did-navigate', reapplySettings);
    wc.on('did-navigate-in-page', reapplySettings);
    wc.on('did-frame-finish-load', reapplySettings);

    wc.on('media-started-playing', () => {
      this.emitTabUpdated(tabId, { audible: true });
      view.webContents.executeJavaScript('window.bvMedia?.startPolling()').catch(() => {});
    });
    wc.on('media-paused', () => {
      this.emitTabUpdated(tabId, { audible: false });
      view.webContents.executeJavaScript('window.bvMedia?._pushState(true); setTimeout(() => window.bvMedia?.stopPolling(), 150)').catch(() => {});
    });

    wc.on('enter-html-full-screen', () => {
      try {
        this.enterHtmlFullScreen(tabId);
      } catch (err) {
        console.error('enterHtmlFullScreen failed:', err);
      }
    });

    wc.on('leave-html-full-screen', () => {
      try {
        this.leaveHtmlFullScreen(tabId);
      } catch (err) {
        console.error('leaveHtmlFullScreen failed:', err);
      }
    });

    wc.on('destroyed', () => {
      try {
        const { clearUpgradedUrl } = require('./security/session-policy');
        clearUpgradedUrl(wc.id);
      } catch (err) {
        console.error('clearUpgradedUrl failed on destroyed:', err);
      }
    });

    wc.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame) return;

      const settings = getAllSettings(profileId);
      if (!settings.httpsOnlyMode) return;

      try {
        const { getOriginalUpgradedUrl, clearUpgradedUrl } = require('./security/session-policy');
        const originalHttpUrl = getOriginalUpgradedUrl(wc.id);
        
        if (originalHttpUrl) {
          // Check for standard connection/SSL/DNS failure codes
          // Error codes are negative in Chromium (Electron)
          const isInterrupted = errorCode === -3; // ERR_ABORTED is usually user stop/cancellation
          if (!isInterrupted) {
            console.log(`[HTTPS-Only] Upgrade failed for ${validatedURL} with code ${errorCode} (${errorDescription}). Redirecting to warning interstitial.`);
            clearUpgradedUrl(wc.id);
            this.loadHttpsOnlyInterstitial(tabId, originalHttpUrl);
          }
        }
      } catch (err) {
        console.error('[HTTPS-Only] Error handling did-fail-load:', err);
      }
    });

    wc.on('render-process-gone', (_e, details) => {
      console.warn(`[crash] tab ${tabId} renderer gone:`, details.reason);
      this.handleRendererCrash(tabId, details.reason);
    });

    wc.on('found-in-page', (_e, result) => {
      const rec = this.tabs.get(tabId);
      if (!rec) return;
      const win = this.getWindow(rec.windowId);
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.FoundInPage, { ...result, tabId });
      }
    });

    wc.on('will-navigate', (e, url) => {
      const reason = blockReasonForBrowserViewNav(url, wc.getURL());
      if (reason) {
        console.warn(`[security] blocked will-navigate (${reason}):`, url);
        e.preventDefault();
        return;
      }
      
      if (isMaliciousUrlSync(url) && !isBypassed(url)) {
        console.warn(`[security] malicious site blocked:`, url);
        e.preventDefault();
        this.loadSafeBrowsingInterstitial(tabId, url);
      }
    });

    wc.on('will-redirect', (e, url) => {
      const reason = blockReasonForBrowserViewNav(url, wc.getURL());
      if (reason) {
        console.warn(`[security] blocked will-redirect (${reason}):`, url);
        e.preventDefault();
        return;
      }

      if (isMaliciousUrlSync(url) && !isBypassed(url)) {
        console.warn(`[security] malicious site blocked (redirect):`, url);
        e.preventDefault();
        this.loadSafeBrowsingInterstitial(tabId, url);
      }
    });

    wc.on('did-create-window', (childWindow, details) => {
      if (isGoogleAuthUrl(details.url)) {
        attachAuthPopupSecurity(childWindow);
      }
    });

    wc.setWindowOpenHandler(({ url, disposition }) => {
      const rec = this.tabs.get(tabId);
      if (!rec) return { action: 'deny' };
      const win = this.getWindow(rec.windowId);
      if (!win || win.isDestroyed()) return { action: 'deny' };
      
      const reason = blockReasonForBrowserViewNav(url, wc.getURL());
      if (reason) {
        console.warn(`[security] blocked window.open (${reason}):`, url);
        return { action: 'deny' };
      }
      if (isGoogleAuthUrl(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            parent: win,
            modal: false,
            show: true,
            width: 520,
            height: 680,
            minWidth: 420,
            minHeight: 560,
            title: 'Google sign in',
            webPreferences: {
              session: wc.session,
              contextIsolation: true,
              nodeIntegration: false,
              nodeIntegrationInWorker: false,
              nodeIntegrationInSubFrames: false,
              sandbox: false,
              webSecurity: true,
              allowRunningInsecureContent: false,
              webviewTag: false,
              plugins: true,
            },
          },
        };
      }
      if (
        disposition === 'foreground-tab' ||
        disposition === 'background-tab' ||
        disposition === 'new-window' ||
        disposition === 'default'
      ) {
        win.webContents.send(IPC.NewTabRequested, url);
        return { action: 'deny' };
      }
      return { action: 'deny' };
    });

    wc.on('context-menu', (event, params) => {
      event.preventDefault();
      const rec = this.tabs.get(tabId);
      if (!rec) return;
      const win = this.getWindow(rec.windowId);
      if (!win || win.isDestroyed()) return;

      const openInNewTab = (url: string) => {
        const reason = blockReasonForBrowserViewNav(url, wc.getURL());
        if (reason) {
          console.warn(`[security] blocked context-menu open (${reason}):`, url);
          return;
        }
        win.webContents.send(IPC.NewTabRequested, url);
      };

      const menu = new Menu();

      menu.append(new MenuItem({
        label: 'Back',
        enabled: wc.canGoBack(),
        click: () => wc.goBack()
      }));
      menu.append(new MenuItem({
        label: 'Forward',
        enabled: wc.canGoForward(),
        click: () => wc.goForward()
      }));
      menu.append(new MenuItem({
        label: 'Reload',
        click: () => wc.reload()
      }));
      menu.append(new MenuItem({ type: 'separator' }));

      if (params.linkURL) {
        menu.append(new MenuItem({
          label: 'Open link in new tab',
          enabled: !blockReasonForBrowserViewNav(params.linkURL, wc.getURL()),
          click: () => openInNewTab(params.linkURL)
        }));
        menu.append(new MenuItem({
          label: 'Copy link address',
          click: () => clipboard.writeText(params.linkURL)
        }));
        menu.append(new MenuItem({ type: 'separator' }));
      }

      if (params.mediaType === 'image' && params.srcURL) {
        menu.append(new MenuItem({
          label: 'Open image in new tab',
          enabled: !blockReasonForBrowserViewNav(params.srcURL, wc.getURL()),
          click: () => openInNewTab(params.srcURL)
        }));
        menu.append(new MenuItem({
          label: 'Copy image address',
          click: () => clipboard.writeText(params.srcURL)
        }));
        menu.append(new MenuItem({ type: 'separator' }));
      }

      if (params.selectionText) {
        const truncated = params.selectionText.trim().substring(0, 50);
        const searchLabel = `Search Google for "${truncated}${params.selectionText.trim().length > 50 ? '...' : ''}"`;
        menu.append(new MenuItem({
          label: searchLabel,
          click: () => {
            const query = encodeURIComponent(params.selectionText.trim());
            openInNewTab(`https://www.google.com/search?q=${query}`);
          }
        }));
        menu.append(new MenuItem({ type: 'separator' }));
      }

      if (params.isEditable) {
        menu.append(new MenuItem({
          label: 'Cut',
          enabled: params.editFlags.canCut,
          click: () => wc.cut()
        }));
        menu.append(new MenuItem({
          label: 'Copy',
          enabled: params.editFlags.canCopy,
          click: () => wc.copy()
        }));
        menu.append(new MenuItem({
          label: 'Paste',
          enabled: params.editFlags.canPaste,
          click: () => wc.paste()
        }));
        menu.append(new MenuItem({
          label: 'Select all',
          enabled: params.editFlags.canSelectAll,
          click: () => wc.selectAll()
        }));
        menu.append(new MenuItem({ type: 'separator' }));
      } else if (params.selectionText) {
        menu.append(new MenuItem({
          label: 'Copy',
          enabled: params.editFlags.canCopy,
          click: () => wc.copy()
        }));
        menu.append(new MenuItem({ type: 'separator' }));
      }

      menu.append(new MenuItem({
        label: 'Print...',
        accelerator: 'CmdOrCtrl+P',
        click: () => wc.print()
      }));
      menu.append(new MenuItem({
        label: 'View page source',
        accelerator: 'CmdOrCtrl+U',
        click: () => {
          const sourceUrl = `chrome://view-source/?url=${encodeURIComponent(wc.getURL())}&targetTabId=${tabId}`;
          win.webContents.send(IPC.NewTabRequested, sourceUrl);
        }
      }));
      menu.append(new MenuItem({
        label: 'Inspect',
        accelerator: 'F12',
        click: () => {
          if (!wc.isDevToolsOpened()) {
            wc.openDevTools({ mode: 'detach' });
          } else {
            wc.closeDevTools();
          }
        }
      }));

      menu.popup({ window: win });
    });
  }
}
