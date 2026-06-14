import { create } from 'zustand';
import type { ReadingListItem } from '@shared/tab-types';

interface ReadingListState {
  items: ReadingListItem[];
  refresh: () => Promise<void>;
  add: (item: { url: string; title: string; favicon?: string | null }) => Promise<void>;
  remove: (url: string) => Promise<void>;
  updateStatus: (id: number, status: number) => Promise<void>;
}

export const useReadingListStore = create<ReadingListState>((set, get) => ({
  items: [],

  refresh: async () => {
    try {
      const items = await window.bridge.getReadingList();
      set({ items });
    } catch (err) {
      console.error('Failed to load reading list:', err);
    }
  },

  add: async (item) => {
    try {
      const saved = await window.bridge.addReadingListItem(item);
      set((s) => {
        const filtered = s.items.filter((x) => x.url !== saved.url);
        return { items: [saved, ...filtered] };
      });
    } catch (err) {
      console.error('Failed to add reading list item:', err);
    }
  },

  remove: async (url) => {
    try {
      await window.bridge.removeReadingListItem(url);
      set((s) => ({ items: s.items.filter((x) => x.url !== url) }));
    } catch (err) {
      console.error('Failed to remove reading list item:', err);
    }
  },

  updateStatus: async (id, status) => {
    try {
      await window.bridge.updateReadingListItem(id, status);
      set((s) => ({
        items: s.items.map((x) => (x.id === id ? { ...x, readStatus: status } : x)),
      }));
    } catch (err) {
      console.error('Failed to update reading list item status:', err);
    }
  },
}));
