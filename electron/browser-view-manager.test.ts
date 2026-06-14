import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BrowserViewManager } from './browser-view-manager';
import { BrowserWindow, BrowserView } from 'electron';

// Mock electron
const { mockWindowsList, mockBlockReasonForBrowserViewNav, mockPopup, mockMenuItems, mockClipboardWriteText } = vi.hoisted(() => ({
  mockWindowsList: [] as any[],
  mockBlockReasonForBrowserViewNav: vi.fn(),
  mockPopup: vi.fn(),
  mockMenuItems: [] as any[],
  mockClipboardWriteText: vi.fn(),
}));
vi.mock('electron', () => {
  class MockWebContents {
    id = Math.floor(Math.random() * 100000);
    session = { id: 'session-1' };
    loadURL = vi.fn().mockResolvedValue(undefined);
    getURL = vi.fn().mockReturnValue('https://example.com');
    getTitle = vi.fn().mockReturnValue('Example');
    isDestroyed = vi.fn().mockReturnValue(false);
    isLoading = vi.fn().mockReturnValue(false);
    getZoomFactor = vi.fn().mockReturnValue(1);
    setBackgroundThrottling = vi.fn();
    handlers = new Map<string, any[]>();
    on = vi.fn((channel: string, listener: any) => {
      const existing = this.handlers.get(channel) || [];
      existing.push(listener);
      this.handlers.set(channel, existing);
      return this;
    });
    once = vi.fn();
    setWindowOpenHandler = vi.fn();
    send = vi.fn();
    canGoBack = vi.fn().mockReturnValue(false);
    canGoForward = vi.fn().mockReturnValue(false);
    setZoomFactor = vi.fn();
    openDevTools = vi.fn();
    isDevToolsOpened = vi.fn().mockReturnValue(false);
    findInPage = vi.fn();
    stopFindInPage = vi.fn();
    executeJavaScript = vi.fn().mockResolvedValue(undefined);
    reload = vi.fn();
    reloadIgnoringCache = vi.fn();
    stop = vi.fn();
    print = vi.fn();
    setAudioMuted = vi.fn();
    closeDevTools = vi.fn();
    goBack = vi.fn();
    goForward = vi.fn();
    cut = vi.fn();
    copy = vi.fn();
    paste = vi.fn();
    selectAll = vi.fn();
  }
  class MockView {
    webContents = new MockWebContents();
    setBounds = vi.fn();
    setAutoResize = vi.fn();
    setBackgroundColor = vi.fn();
  }
  class MockWindow {
    static getAllWindows = vi.fn().mockReturnValue(mockWindowsList);
    windowId = '';
    on = vi.fn();
    getContentSize = vi.fn().mockReturnValue([1280, 800]);
    addBrowserView = vi.fn();
    removeBrowserView = vi.fn();
    setTopBrowserView = vi.fn();
    getBrowserViews = vi.fn().mockReturnValue([]);
    isDestroyed = vi.fn().mockReturnValue(false);
    isFullScreen = vi.fn().mockReturnValue(false);
    setFullScreen = vi.fn();
    webContents = {
      send: vi.fn(),
      session: { id: 'window-session' },
    };
  }
  return {
    BrowserWindow: MockWindow,
    BrowserView: MockView,
    clipboard: {
      writeText: mockClipboardWriteText,
    },
    Menu: class MockMenu {
      append = vi.fn((item: any) => mockMenuItems.push(item));
      popup = mockPopup;
    },
    MenuItem: class MockMenuItem {
      constructor(public options: any) {
        Object.assign(this, options);
      }
    },
  };
});

// Mock dependencies
vi.mock('./utils/url-utils', () => ({
  isInternalUrl: (url: string) => url?.startsWith('chrome://'),
}));

vi.mock('./security/url-policy', () => ({
  blockReasonForBrowserViewNav: mockBlockReasonForBrowserViewNav,
}));

vi.mock('./db/settings', () => ({
  getAllSettings: vi.fn().mockReturnValue({
    tabSleepTimeoutMinutes: 10,
    tabSleepMemoryThresholdMB: 1024,
  }),
}));

vi.mock('./db/history', () => ({
  addHistoryEntry: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('./db/passwords', () => ({
  getPasswordsForOrigin: vi.fn().mockResolvedValue([]),
}));

describe('BrowserViewManager', () => {
  let mainWindow: any;
  let manager: BrowserViewManager;
  const windowId = 'win-1';

  beforeEach(() => {
    vi.clearAllMocks();
    mockMenuItems.length = 0;
    mockBlockReasonForBrowserViewNav.mockReturnValue(null);
    mockWindowsList.length = 0;
    mainWindow = new BrowserWindow();
    mainWindow.windowId = windowId;
    mockWindowsList.push(mainWindow);
    manager = new BrowserViewManager();
  });

  it('creates a new tab', () => {
    const { tabId, isInternal } = manager.createView(windowId, 'https://example.com');
    expect(tabId).toBeDefined();
    expect(isInternal).toBe(false);
    expect(manager.getTabCount()).toBe(1);
    expect(manager.getView(tabId)).toBeDefined();
  });

  it('activates a tab', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com');
    manager.activateView(windowId, tabId);
    expect(manager.getActiveTabId(windowId)).toBe(tabId);
    expect(mainWindow.addBrowserView).toHaveBeenCalled();
  });

  it('sleeps a tab', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com', true);
    const ok = manager.sleepTab(tabId, 'manual');
    expect(ok).toBe(true);
    expect(manager.isAsleep(tabId)).toBe(true);
    expect(manager.getView(tabId)).toBeUndefined();
  });

  it('wakes a tab', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com', true);
    manager.sleepTab(tabId, 'manual');
    const ok = manager.wakeTab(tabId);
    expect(ok).toBe(true);
    expect(manager.isAsleep(tabId)).toBe(false);
    expect(manager.getView(tabId)).toBeDefined();
  });

  it('updates snapshot on sleep', () => {
    const { tabId } = manager.createView(windowId, 'https://initial.com');
    const view = manager.getView(tabId)!;
    (view.webContents.getURL as any).mockReturnValue('https://updated.com');
    (view.webContents.getTitle as any).mockReturnValue('Updated Title');
    
    manager.sleepTab(tabId, 'manual', true);
    
    // Wake and check the NEW view (old one was destroyed during sleep)
    manager.wakeTab(tabId);
    const newView = manager.getView(tabId)!;
    expect(newView.webContents.loadURL).toHaveBeenCalledWith('https://updated.com');
  });

  it('closes a tab', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com');
    manager.closeView(tabId);
    expect(manager.getTabCount()).toBe(0);
    expect(manager.hasTab(tabId)).toBe(false);
  });

  it('allows Google auth popups with the originating window session', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com');
    const view = manager.getView(tabId)!;
    const handler = (view.webContents.setWindowOpenHandler as any).mock.calls[0][0];

    const result = handler({
      url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=test',
      disposition: 'new-window',
    });

    expect(result.action).toBe('allow');
    expect(result.overrideBrowserWindowOptions.parent).toBe(mainWindow);
    expect(result.overrideBrowserWindowOptions.webPreferences.session).toBe(view.webContents.session);
    expect(mainWindow.webContents.send).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining('accounts.google.com'));
  });

  it('keeps ordinary window.open requests as browser tabs', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com');
    const view = manager.getView(tabId)!;
    const handler = (view.webContents.setWindowOpenHandler as any).mock.calls[0][0];

    const result = handler({
      url: 'https://example.org',
      disposition: 'new-window',
    });

    expect(result).toEqual({ action: 'deny' });
    expect(mainWindow.webContents.send).toHaveBeenCalledWith('browser:new-tab-requested', 'https://example.org');
  });

  it('denies dangerous popup URLs', () => {
    mockBlockReasonForBrowserViewNav.mockImplementation((url: string) => (
      url.startsWith('javascript:') ? 'javascript-url' : null
    ));
    const { tabId } = manager.createView(windowId, 'https://example.com');
    const view = manager.getView(tabId)!;
    const handler = (view.webContents.setWindowOpenHandler as any).mock.calls[0][0];

    const result = handler({
      url: 'javascript:alert(1)',
      disposition: 'new-window',
    });

    expect(result).toEqual({ action: 'deny' });
    expect(mainWindow.webContents.send).not.toHaveBeenCalledWith('browser:new-tab-requested', 'javascript:alert(1)');
  });

  it('prints a live tab and no-ops for missing tabs', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com');
    const view = manager.getView(tabId)!;

    manager.print(tabId);
    manager.print('00000000-0000-4000-8000-000000000000');

    expect(view.webContents.print).toHaveBeenCalledTimes(1);
  });

  it('stores and restores the latest closed tab metadata', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com');
    const view = manager.getView(tabId)!;
    (view.webContents.getURL as any).mockReturnValue('https://closed.example/path');
    (view.webContents.getTitle as any).mockReturnValue('Closed Title');
    const rec = manager.getTabRecord(tabId)!;
    rec.snapshotFavicon = 'https://closed.example/favicon.ico';

    manager.closeView(tabId);
    const restored = manager.restoreClosedTab(windowId);

    expect(restored?.url).toBe('https://closed.example/path');
    expect(restored?.title).toBe('Closed Title');
    expect(restored?.favicon).toBe('https://closed.example/favicon.ico');
    expect(restored?.tabId).toBeDefined();
  });

  it('does not store new tab pages in the closed-tab stack', () => {
    const { tabId } = manager.createView(windowId, 'chrome://newtab');
    const view = manager.getView(tabId)!;
    (view.webContents.getURL as any).mockReturnValue('chrome://newtab');

    manager.closeView(tabId);

    expect(manager.restoreClosedTab(windowId)).toBeNull();
  });

  it('context menu opens allowed links in new tabs', () => {
    const { tabId } = manager.createView(windowId, 'https://example.com');
    const view = manager.getView(tabId)! as any;
    const handler = view.webContents.handlers.get('context-menu')[0];

    handler({ preventDefault: vi.fn() }, {
      linkURL: 'https://target.example',
      mediaType: 'none',
      srcURL: '',
      selectionText: '',
      isEditable: false,
      editFlags: { canCopy: false, canCut: false, canPaste: false, canSelectAll: false },
    });
    const openLink = mockMenuItems.find((item) => item.label === 'Open link in new tab');
    openLink.click();

    expect(mainWindow.webContents.send).toHaveBeenCalledWith('browser:new-tab-requested', 'https://target.example');
  });

  it('context menu blocks disallowed link opens', () => {
    mockBlockReasonForBrowserViewNav.mockImplementation((url: string) => (
      url.startsWith('javascript:') ? 'javascript-url' : null
    ));
    const { tabId } = manager.createView(windowId, 'https://example.com');
    const view = manager.getView(tabId)! as any;
    const handler = view.webContents.handlers.get('context-menu')[0];

    handler({ preventDefault: vi.fn() }, {
      linkURL: 'javascript:alert(1)',
      mediaType: 'none',
      srcURL: '',
      selectionText: '',
      isEditable: false,
      editFlags: { canCopy: false, canCut: false, canPaste: false, canSelectAll: false },
    });
    const openLink = mockMenuItems.find((item) => item.label === 'Open link in new tab');
    openLink.click();

    expect(openLink.enabled).toBe(false);
    expect(mainWindow.webContents.send).not.toHaveBeenCalledWith('browser:new-tab-requested', 'javascript:alert(1)');
  });
});
