import { create } from 'zustand';
import type { HistoryEntry } from '@shared/tab-types';

interface HistoryState {
  recent: HistoryEntry[];
  loading: boolean;
  error: string | null;
  refresh: (limit?: number) => Promise<void>;
  search: (query: string) => Promise<HistoryEntry[]>;
  remove: (id: number) => Promise<void>;
  clear: (sinceMs?: number) => Promise<void>;
  removeBulk: (ids: number[]) => Promise<void>;
}

export const useHistoryStore = create<HistoryState>((set) => ({
  recent: [],
  loading: false,
  error: null,

  refresh: async (limit = 500) => {
    set({ loading: true, error: null });
    try {
      const recent = await window.bridge.getHistory(limit);
      set({ recent, loading: false });
    } catch (err) {
      set({ loading: false, error: (err as Error).message });
    }
  },

  search: async (query) => {
    if (!query.trim()) return [];
    try {
      return await window.bridge.searchHistory(query);
    } catch (err) {
      console.error('Failed to search history:', err);
      return [];
    }
  },

  remove: async (id) => {
    try {
      await window.bridge.deleteHistory(id);
      set((s) => ({ recent: s.recent.filter((e) => e.id !== id) }));
    } catch (err) {
      console.error('Failed to delete history entry:', err);
    }
  },

  clear: async (sinceMs) => {
    try {
      await window.bridge.clearHistory(sinceMs);
      if (!sinceMs) {
        set({ recent: [] });
      } else {
        set((s) => ({ recent: s.recent.filter((e) => e.visitTime < sinceMs) }));
      }
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  },

  removeBulk: async (ids) => {
    const results = await Promise.allSettled(ids.map((id) => window.bridge.deleteHistory(id)));
    const failures = results.filter((r) => r.status === 'rejected');
    if (failures.length > 0) {
      console.error(`${failures.length} history entry/entries failed to delete`);
    }
    set((s) => ({ recent: s.recent.filter((e) => !ids.includes(e.id)) }));
  },
}));
