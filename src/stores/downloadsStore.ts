import { create } from 'zustand';
import type { DownloadItem } from '@shared/tab-types';
import type { DownloadProgressEvent } from '@shared/ipc-types';

interface DownloadsState {
  downloads: DownloadItem[];
  shelfOpen: boolean;
  refresh: () => Promise<void>;
  applyEvent: (e: DownloadProgressEvent) => void;
  setShelfOpen: (v: boolean) => void;
  clear: () => Promise<void>;
}

export const useDownloadsStore = create<DownloadsState>((set, get) => ({
  downloads: [],
  shelfOpen: false,

  refresh: async () => {
    try {
      const downloads = await window.bridge.getDownloads();
      set({ downloads });
    } catch (err) {
      console.error('Failed to load downloads:', err);
    }
  },

  applyEvent: (e) => {
    const idx = get().downloads.findIndex((d) => d.id === e.id);
    if (idx === -1) {
      set({ shelfOpen: true });
      get().refresh();
      return;
    }
    set((s) => {
      const updated = { ...s.downloads[idx] };
      if (e.receivedBytes !== undefined) updated.receivedBytes = e.receivedBytes;
      if (e.totalBytes !== undefined) updated.totalBytes = e.totalBytes;
      if (e.state !== undefined) updated.state = e.state;
      if (e.savePath !== undefined) updated.savePath = e.savePath;
      if (updated.state !== 'in_progress' && !updated.completedAt) {
        updated.completedAt = Date.now();
      }
      const next = [...s.downloads];
      next[idx] = updated;
      return { downloads: next, shelfOpen: true };
    });
  },

  setShelfOpen: (v) => set({ shelfOpen: v }),

  clear: async () => {
    try {
      await window.bridge.clearDownloads();
    } catch (err) {
      console.warn('Failed to clear downloads:', err);
    }
    set({ downloads: [], shelfOpen: false });
  },
}));
