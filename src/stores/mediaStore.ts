import { create } from 'zustand';
import type { MediaAction, MediaStateChangedEvent } from '@shared/ipc-types';

interface MediaStore {
  current: MediaStateChangedEvent | null;
  /** Optimistic local-only state used between an action and the next polled tick. */
  optimisticPlaying: boolean | null;
  update: (e: MediaStateChangedEvent) => void;
  clear: () => void;
  requestAction: (action: MediaAction, seekTime?: number) => void;
}

export const useMediaStore = create<MediaStore>((set, get) => ({
  current: null,
  optimisticPlaying: null,

  update: (e) => set({ current: e, optimisticPlaying: null }),

  clear: () => set({ current: null, optimisticPlaying: null }),

  requestAction: (action, seekTime) => {
    const c = get().current;
    if (!c) return;
    // Optimistically flip play/pause so the button feels instant — the polled
    // state will reconcile within 500ms.
    if (action === 'play') set({ optimisticPlaying: true });
    else if (action === 'pause') set({ optimisticPlaying: false });
    try {
      window.bridge.mediaAction({ tabId: c.tabId, action, seekTime });
    } catch (err) {
      console.error('Failed to send media action:', err);
    }
  },
}));
