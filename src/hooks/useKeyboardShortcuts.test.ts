import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useBrowserStore } from '@/stores/browserStore';
import { useShortcutStore } from '@/stores/shortcutStore';


const mockCreateTab = vi.fn().mockResolvedValue({ tabId: 'new-tab-uuid', tab: {} });
const mockCloseTab = vi.fn();
const mockSwitchTab = vi.fn();
const mockNavigate = vi.fn();
const mockReload = vi.fn();
const mockHardReload = vi.fn();
const mockGoBack = vi.fn();
const mockGoForward = vi.fn();
const mockStop = vi.fn();
const mockSetZoom = vi.fn();
const mockOpenDevTools = vi.fn();
const mockStopFindInPage = vi.fn();
const mockPrint = vi.fn();
const mockRestoreClosedTab = vi.fn();

function fireKey(key: string, mods: { ctrl?: boolean; meta?: boolean; shift?: boolean; alt?: boolean } = {}) {
  const e = new KeyboardEvent('keydown', {
    key,
    ctrlKey: mods.ctrl ?? false,
    metaKey: mods.meta ?? false,
    shiftKey: mods.shift ?? false,
    altKey: mods.alt ?? false,
    bubbles: true,
    cancelable: true,
  });
  document.dispatchEvent(e);
  return e;
}

const makeTab = (id: string, url = 'https://example.com', overrides: Record<string, any> = {}) => ({
  id, windowId: 'win-1', url, title: 'Test', favicon: null, loading: false,
  canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: false,
  ...overrides,
});

describe('useKeyboardShortcuts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useBrowserStore.setState({
      tabs: [],
      activeTabId: null,
      isMaximized: false, isFullScreen: false, findBarOpen: false,
    });
    useShortcutStore.setState({
      shortcuts: [
        { action: 'tab-new', key: 'Ctrl+T' },
        { action: 'tab-close', key: 'Ctrl+W' },
        { action: 'tab-restore', key: 'Ctrl+Shift+T' },
        { action: 'window-new', key: 'Ctrl+N' },
        { action: 'window-incognito', key: 'Ctrl+Shift+N' },
        { action: 'bookmarks-toggle', key: 'Ctrl+Shift+B' },
        { action: 'history-show', key: 'Ctrl+H' },
        { action: 'find-in-page', key: 'Ctrl+F' },
        { action: 'reload', key: 'Ctrl+R' },
        { action: 'hard-reload', key: 'Ctrl+Shift+R' },
        { action: 'sidebar-toggle', key: 'Ctrl+S' },
      ],
    });
    (global.window as any).bridge = {
      createTab: mockCreateTab,
      closeTab: mockCloseTab,
      switchTab: mockSwitchTab,
      navigate: mockNavigate,
      reload: mockReload,
      hardReload: mockHardReload,
      goBack: mockGoBack,
      goForward: mockGoForward,
      stop: mockStop,
      setZoom: mockSetZoom,
      openDevTools: mockOpenDevTools,
      stopFindInPage: mockStopFindInPage,
      print: mockPrint,
      restoreClosedTab: mockRestoreClosedTab,
      platform: 'win32',
      windowId: 'win-1',
    };
  });

  afterEach(() => {
    useBrowserStore.setState({ tabs: [], activeTabId: null, findBarOpen: false });
  });

  it('Ctrl+T creates new tab', async () => {
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('t', { ctrl: true });
    await vi.waitFor(() => {
      expect(mockCreateTab).toHaveBeenCalled();
    });
    const s = useBrowserStore.getState();
    expect(s.tabs.some((t) => t.id === 'new-tab-uuid')).toBe(true);
    expect(s.activeTabId).toBe('new-tab-uuid');
  });

  it('Ctrl+W closes active tab', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('w', { ctrl: true });
    await vi.waitFor(() => {
      expect(mockCloseTab).toHaveBeenCalledWith('tab-1');
    });
    const s = useBrowserStore.getState();
    expect(s.tabs.some((t) => t.id === 'tab-1')).toBe(false);
  });

  it('Ctrl+Tab switches to next tab', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().addTab(makeTab('tab-2'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('Tab', { ctrl: true });
    expect(mockSwitchTab).toHaveBeenCalledWith('tab-2');
    expect(useBrowserStore.getState().activeTabId).toBe('tab-2');
  });

  it('Ctrl+Shift+Tab switches to previous tab', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().addTab(makeTab('tab-2'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('Tab', { ctrl: true, shift: true });
    expect(mockSwitchTab).toHaveBeenCalledWith('tab-2');
    expect(useBrowserStore.getState().activeTabId).toBe('tab-2');
  });

  it('Ctrl+<number> switches to tab by index', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().addTab(makeTab('tab-2'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('2', { ctrl: true });
    expect(mockSwitchTab).toHaveBeenCalledWith('tab-2');
  });

  it('F5 reloads active tab', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('F5');
    expect(mockReload).toHaveBeenCalledWith('tab-1');
  });

  it('Ctrl+R reloads active tab', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('r', { ctrl: true });
    expect(mockReload).toHaveBeenCalledWith('tab-1');
  });

  it('Ctrl+Shift+R hard reloads', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('r', { ctrl: true, shift: true });
    expect(mockHardReload).toHaveBeenCalledWith('tab-1');
  });

  it('Alt+Left goes back', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('ArrowLeft', { alt: true });
    expect(mockGoBack).toHaveBeenCalledWith('tab-1');
  });

  it('Alt+Right goes forward', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('ArrowRight', { alt: true });
    expect(mockGoForward).toHaveBeenCalledWith('tab-1');
  });

  it('Ctrl+= zooms in', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('=', { ctrl: true });
    expect(mockSetZoom).toHaveBeenCalledWith({ windowId: 'win-1', tabId: 'tab-1', factor: 1.1 });
  });

  it('Ctrl+- zooms out', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1', 'https://example.com', { zoomFactor: 1.5 }));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('-', { ctrl: true });
    expect(mockSetZoom).toHaveBeenCalledWith({ windowId: 'win-1', tabId: 'tab-1', factor: 1.4 });
  });

  it('Ctrl+0 resets zoom', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1', 'https://example.com', { zoomFactor: 2 }));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('0', { ctrl: true });
    expect(mockSetZoom).toHaveBeenCalledWith({ windowId: 'win-1', tabId: 'tab-1', factor: 1 });
  });

  it('Ctrl+H navigates to history', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('h', { ctrl: true });
    expect(mockNavigate).toHaveBeenCalledWith({ windowId: 'win-1', tabId: 'tab-1', url: 'chrome://history' });
  });

  it('Ctrl+J navigates to downloads', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('j', { ctrl: true });
    expect(mockNavigate).toHaveBeenCalledWith({ windowId: 'win-1', tabId: 'tab-1', url: 'chrome://downloads' });
  });

  it('Ctrl+, opens settings', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey(',', { ctrl: true });
    expect(mockNavigate).toHaveBeenCalledWith({ windowId: 'win-1', tabId: 'tab-1', url: 'chrome://settings' });
  });

  it('Escape stops loading on active tab', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1', 'https://example.com', { loading: true }));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('Escape');
    expect(mockStop).toHaveBeenCalledWith('tab-1');
  });

  it('Ctrl+Shift+I opens devtools', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('i', { ctrl: true, shift: true });
    expect(mockOpenDevTools).toHaveBeenCalledWith('tab-1');
  });

  it('Ctrl+P prints active tab', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('p', { ctrl: true });
    expect(mockPrint).toHaveBeenCalledWith('tab-1');
  });

  it('Ctrl+U creates a view-source tab for external pages', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1', 'https://example.com/path?q=1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('u', { ctrl: true });

    await vi.waitFor(() => {
      expect(mockCreateTab).toHaveBeenCalledWith({
        windowId: 'win-1',
        url: 'chrome://view-source/?url=https%3A%2F%2Fexample.com%2Fpath%3Fq%3D1&targetTabId=tab-1',
      });
    });
    expect(useBrowserStore.getState().activeTabId).toBe('new-tab-uuid');
  });

  it('Ctrl+U ignores internal pages', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1', 'chrome://settings', { isInternal: true }));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('u', { ctrl: true });
    expect(mockCreateTab).not.toHaveBeenCalledWith(expect.objectContaining({
      url: expect.stringContaining('chrome://view-source'),
    }));
  });

  it('Ctrl+Shift+T restores and activates a closed tab', async () => {
    mockRestoreClosedTab.mockResolvedValueOnce({
      tabId: 'restored-tab',
      url: 'https://restored.example',
      title: 'Restored',
      favicon: 'https://restored.example/favicon.ico',
    });
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('t', { ctrl: true, shift: true });

    await vi.waitFor(() => {
      expect(mockRestoreClosedTab).toHaveBeenCalled();
    });
    const restored = useBrowserStore.getState().tabs.find((t) => t.id === 'restored-tab');
    expect(restored?.url).toBe('https://restored.example');
    expect(restored?.favicon).toBe('https://restored.example/favicon.ico');
    expect(useBrowserStore.getState().activeTabId).toBe('restored-tab');
  });

  it('Ctrl+F opens find bar on external pages', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1', 'https://example.com'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    expect(useBrowserStore.getState().findBarOpen).toBe(false);
    fireKey('f', { ctrl: true });
    expect(useBrowserStore.getState().findBarOpen).toBe(true);
  });

  it('Ctrl+F does not open find bar on internal pages', async () => {
    useBrowserStore.getState().addTab(makeTab('tab-1', 'chrome://settings', { isInternal: true }));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('f', { ctrl: true });
    expect(useBrowserStore.getState().findBarOpen).toBe(false);
  });

  it('Ctrl+L focuses omnibox', async () => {
    const input = document.createElement('input');
    input.id = 'omnibox-input';
    document.body.appendChild(input);
    const focusSpy = vi.spyOn(input, 'focus');
    useBrowserStore.getState().addTab(makeTab('tab-1'));
    useBrowserStore.getState().setActiveTab('tab-1');
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('l', { ctrl: true });
    expect(focusSpy).toHaveBeenCalled();
    document.body.removeChild(input);
  });

  it('Ctrl+` creates terminal tab', async () => {
    const mod = await import('./useKeyboardShortcuts');
    renderHook(() => mod.useKeyboardShortcuts());
    fireKey('`', { ctrl: true });
    await vi.waitFor(() => {
      expect(mockCreateTab).toHaveBeenCalled();
    });
    const s = useBrowserStore.getState();
    expect(s.tabs.some((t) => t.url === 'chrome://terminal')).toBe(true);
  });
});
