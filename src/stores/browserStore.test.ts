import { describe, it, expect, beforeEach } from 'vitest';
import { useBrowserStore, getActiveTab } from './browserStore';

describe('Browser Store', () => {
  beforeEach(() => {
    useBrowserStore.setState({
      tabs: [],
      activeTabId: null,
      isMaximized: false,
      isFullScreen: false,
      findBarOpen: false,
      translateOpen: false,
      castOpen: false,
    });
  });

  const makeTab = (id: string, url = 'https://example.com') => ({
    id,
    windowId: 'win-1',
    url,
    title: 'Test',
    favicon: null,
    loading: false,
    canGoBack: false,
    canGoForward: false,
    zoomFactor: 1,
    isInternal: false,
  });

  it('starts empty', () => {
    const s = useBrowserStore.getState();
    expect(s.tabs).toHaveLength(0);
    expect(s.activeTabId).toBeNull();
  });

  it('addTab appends a tab', () => {
    const tab = makeTab('1');
    useBrowserStore.getState().addTab(tab);
    expect(useBrowserStore.getState().tabs).toHaveLength(1);
    expect(useBrowserStore.getState().tabs[0].id).toBe('1');
  });

  it('removeTab removes by id', () => {
    const store = useBrowserStore.getState();
    store.addTab(makeTab('1'));
    store.addTab(makeTab('2'));
    store.setActiveTab('1');
    store.removeTab('1');
    expect(useBrowserStore.getState().tabs).toHaveLength(1);
    expect(useBrowserStore.getState().tabs[0].id).toBe('2');
  });

  it('removeTab switches active to neighbor right', () => {
    const store = useBrowserStore.getState();
    store.addTab(makeTab('1'));
    store.addTab(makeTab('2'));
    store.addTab(makeTab('3'));
    store.setActiveTab('2');
    store.removeTab('2');
    expect(useBrowserStore.getState().activeTabId).toBe('3');
  });

  it('removeTab switches active to neighbor left when last', () => {
    const store = useBrowserStore.getState();
    store.addTab(makeTab('1'));
    store.addTab(makeTab('2'));
    store.setActiveTab('2');
    store.removeTab('2');
    expect(useBrowserStore.getState().activeTabId).toBe('1');
  });

  it('updateTab merges partial data', () => {
    const store = useBrowserStore.getState();
    store.addTab(makeTab('1'));
    store.updateTab('1', { title: 'Updated', loading: true });
    const tab = useBrowserStore.getState().tabs.find(t => t.id === '1')!;
    expect(tab.title).toBe('Updated');
    expect(tab.loading).toBe(true);
  });

  it('updateTab recalculates isInternal on URL change', () => {
    const store = useBrowserStore.getState();
    store.addTab(makeTab('1', 'https://example.com'));
    store.updateTab('1', { url: 'chrome://settings' });
    const tab = useBrowserStore.getState().tabs.find(t => t.id === '1')!;
    expect(tab.isInternal).toBe(true);
  });

  it('reorderTabs reorders correctly', () => {
    const store = useBrowserStore.getState();
    store.addTab(makeTab('1'));
    store.addTab(makeTab('2'));
    store.addTab(makeTab('3'));
    store.reorderTabs(0, 2);
    const ids = useBrowserStore.getState().tabs.map(t => t.id);
    expect(ids).toEqual(['2', '3', '1']);
  });

  it('setActiveTab updates activeTabId', () => {
    useBrowserStore.getState().setActiveTab('test-id');
    expect(useBrowserStore.getState().activeTabId).toBe('test-id');
  });

  it('setWindowState updates maximized/fullscreen', () => {
    useBrowserStore.getState().setWindowState({ isMaximized: true, isFullScreen: true });
    const s = useBrowserStore.getState();
    expect(s.isMaximized).toBe(true);
    expect(s.isFullScreen).toBe(true);
  });

  it('getActiveTab returns active tab', () => {
    const store = useBrowserStore.getState();
    store.addTab(makeTab('1'));
    store.setActiveTab('1');
    const tab = getActiveTab();
    expect(tab).toBeDefined();
    expect(tab!.id).toBe('1');
  });

  it('getActiveTab returns undefined when no active tab', () => {
    expect(getActiveTab()).toBeUndefined();
  });
});
