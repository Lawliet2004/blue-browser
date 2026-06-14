import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import type { HistoryEntry } from '@shared/tab-types';
import { useHistoryStore } from './historyStore';

describe('History Store', () => {
  const mockHistory: HistoryEntry[] = [
    { id: 1, url: 'https://google.com', title: 'Google', favicon: null, visitTime: Date.now() - 5000, visitCount: 2 },
    { id: 2, url: 'https://github.com', title: 'GitHub', favicon: null, visitTime: Date.now() - 10000, visitCount: 5 },
    { id: 3, url: 'https://vitejs.dev', title: 'Vite', favicon: null, visitTime: Date.now() - 2000, visitCount: 1 },
  ];

  beforeAll(() => {
    (global as any).window = global.window || {};
    (global.window as any).bridge = {
      getHistory: vi.fn().mockResolvedValue(mockHistory),
      searchHistory: vi.fn().mockImplementation((q: string) => 
        Promise.resolve(mockHistory.filter(h => h.title!.toLowerCase().includes(q.toLowerCase())))
      ),
      deleteHistory: vi.fn().mockResolvedValue(undefined),
      clearHistory: vi.fn().mockResolvedValue(undefined),
    };
  });

  beforeEach(() => {
    useHistoryStore.setState({ recent: [], loading: false });
    vi.clearAllMocks();
  });

  it('starts empty', () => {
    expect(useHistoryStore.getState().recent).toHaveLength(0);
    expect(useHistoryStore.getState().loading).toBe(false);
  });

  it('refresh fetches history and handles loading state', async () => {
    const refreshPromise = useHistoryStore.getState().refresh();
    expect(useHistoryStore.getState().loading).toBe(true);
    await refreshPromise;
    expect(useHistoryStore.getState().loading).toBe(false);
    expect(window.bridge.getHistory).toHaveBeenCalledWith(500);
    expect(useHistoryStore.getState().recent).toHaveLength(3);
  });

  it('search queries the database and returns filtered entries', async () => {
    const results = await useHistoryStore.getState().search('git');
    expect(window.bridge.searchHistory).toHaveBeenCalledWith('git');
    expect(results).toHaveLength(1); // Matches 'GitHub' only
  });

  it('search returns empty array for empty input', async () => {
    const results = await useHistoryStore.getState().search('  ');
    expect(window.bridge.searchHistory).not.toHaveBeenCalled();
    expect(results).toEqual([]);
  });

  it('remove deletes entry by id and updates store', async () => {
    await useHistoryStore.getState().refresh();
    await useHistoryStore.getState().remove(1);
    expect(window.bridge.deleteHistory).toHaveBeenCalledWith(1);
    expect(useHistoryStore.getState().recent).toHaveLength(2);
    expect(useHistoryStore.getState().recent.some(e => e.id === 1)).toBe(false);
  });

  it('clear completely clears recent when sinceMs is omitted', async () => {
    await useHistoryStore.getState().refresh();
    await useHistoryStore.getState().clear();
    expect(window.bridge.clearHistory).toHaveBeenCalledWith(undefined);
    expect(useHistoryStore.getState().recent).toHaveLength(0);
  });

  it('clear filters recent based on sinceMs', async () => {
    const now = Date.now();
    // Entry 1 visited 5s ago, Entry 2 visited 10s ago, Entry 3 visited 2s ago
    const customHistory = [
      { id: 1, url: 'https://google.com', title: 'Google', favicon: null, visitTime: now - 5000, visitCount: 1 },
      { id: 2, url: 'https://github.com', title: 'GitHub', favicon: null, visitTime: now - 10000, visitCount: 1 },
      { id: 3, url: 'https://vitejs.dev', title: 'Vite', favicon: null, visitTime: now - 2000, visitCount: 1 },
    ];
    useHistoryStore.setState({ recent: customHistory });
    
    // Clear history since 6s ago (keeps older stuff, i.e. visited < 6s ago timestamp, which is 10s ago item)
    const sinceMs = now - 6000;
    await useHistoryStore.getState().clear(sinceMs);
    
    expect(window.bridge.clearHistory).toHaveBeenCalledWith(sinceMs);
    const recent = useHistoryStore.getState().recent;
    expect(recent).toHaveLength(1);
    expect(recent[0].id).toBe(2); // github is 10s ago, so visitTime < sinceMs
  });
});
