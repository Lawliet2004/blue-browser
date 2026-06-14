import { create } from 'zustand';
import type { Bookmark } from '@shared/tab-types';

interface BookmarkState {
  bookmarks: Bookmark[];
  folders: string[];
  refresh: () => Promise<void>;
  add: (b: Bookmark) => Promise<Bookmark>;
  remove: (url: string) => Promise<void>;
  update: (b: Bookmark) => Promise<void>;
  isBookmarked: (url: string) => boolean;
  bar: () => Bookmark[];

  refreshFolders: () => Promise<void>;
  addFolder: (name: string) => Promise<void>;
  renameFolder: (oldName: string, newName: string) => Promise<void>;
  deleteFolder: (name: string) => Promise<void>;
  removeBulk: (urls: string[]) => Promise<void>;
  updatePositions: (bookmarks: Bookmark[]) => Promise<void>;
}

export const useBookmarkStore = create<BookmarkState>((set, get) => ({
  bookmarks: [],
  folders: ['Bookmarks bar', 'Other bookmarks'],

  refresh: async () => {
    try {
      const [bookmarks, folders] = await Promise.all([
        window.bridge.getBookmarks(),
        window.bridge.getBookmarkFolders(),
      ]);
      set({ bookmarks, folders });
    } catch (err) {
      console.error('Failed to refresh bookmarks:', err);
    }
  },

  add: async (b) => {
    try {
      const saved = await window.bridge.addBookmark(b);
      set((s) => {
        const filtered = s.bookmarks.filter((x) => x.url !== saved.url);
        return { bookmarks: [...filtered, saved] };
      });
      return saved;
    } catch (err) {
      console.error('Failed to add bookmark:', err);
      throw err;
    }
  },

  remove: async (url) => {
    try {
      await window.bridge.removeBookmark(url);
      set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.url !== url) }));
    } catch (err) {
      console.error('Failed to remove bookmark:', err);
    }
  },

  update: async (b) => {
    try {
      await window.bridge.updateBookmark(b);
      set((s) => ({
        bookmarks: s.bookmarks.map((x) => (x.id === b.id ? b : x)),
      }));
    } catch (err) {
      console.error('Failed to update bookmark:', err);
    }
  },

  isBookmarked: (url) => get().bookmarks.some((b) => b.url === url),

  bar: () => get().bookmarks.filter((b) => b.folder === 'Bookmarks bar').sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),

  refreshFolders: async () => {
    try {
      const folders = await window.bridge.getBookmarkFolders();
      set({ folders });
    } catch (err) {
      console.error('Failed to refresh bookmark folders:', err);
    }
  },

  addFolder: async (name) => {
    try {
      await window.bridge.addBookmarkFolder(name);
      await get().refreshFolders();
      await get().refresh();
    } catch (err) {
      console.error('Failed to add bookmark folder:', err);
    }
  },

  renameFolder: async (oldName, newName) => {
    try {
      await window.bridge.renameBookmarkFolder(oldName, newName);
      await get().refresh();
    } catch (err) {
      console.error('Failed to rename bookmark folder:', err);
    }
  },

  deleteFolder: async (name) => {
    try {
      await window.bridge.deleteBookmarkFolder(name);
      await get().refresh();
    } catch (err) {
      console.error('Failed to delete bookmark folder:', err);
    }
  },

  removeBulk: async (urls) => {
    const results = await Promise.allSettled(urls.map((url) => window.bridge.removeBookmark(url)));
    const failures = results.filter((r) => r.status === 'rejected');
    if (failures.length > 0) {
      console.error(`${failures.length} bookmark(s) failed to delete`);
    }
    set((s) => ({ bookmarks: s.bookmarks.filter((b) => !urls.includes(b.url)) }));
  },

  updatePositions: async (updatedBookmarks) => {
    try {
      const results = await Promise.allSettled(updatedBookmarks.map((b) => window.bridge.updateBookmark(b)));
      const failures = results.filter((r) => r.status === 'rejected');
      if (failures.length > 0) {
        console.error(`${failures.length} bookmark position update(s) failed`);
      }
      set((s) => {
        const idMap = new Map(updatedBookmarks.map((b) => [b.id, b]));
        return {
          bookmarks: s.bookmarks.map((b) => (b.id && idMap.has(b.id) ? idMap.get(b.id)! : b)),
        };
      });
    } catch (err) {
      console.error('Failed to update bookmark positions:', err);
    }
  },
}));
