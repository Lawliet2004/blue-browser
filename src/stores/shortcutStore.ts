import { create } from 'zustand';

export interface Shortcut {
  action: string;
  key: string;
}

interface ShortcutState {
  shortcuts: Shortcut[];
  loaded: boolean;
  refresh: () => Promise<void>;
  update: (action: string, key: string) => Promise<void>;
  reset: () => Promise<void>;
  getBinding: (action: string) => string;
}

export const useShortcutStore = create<ShortcutState>((set, get) => ({
  shortcuts: [],
  loaded: false,

  refresh: async () => {
    try {
      const shortcuts = await window.bridge.getShortcuts();
      set({ shortcuts, loaded: true });
    } catch (err) {
      console.error('Failed to load shortcuts:', err);
      set({ loaded: true });
    }
  },

  update: async (action, key) => {
    try {
      await window.bridge.updateShortcut(action, key);
      set((s) => ({
        shortcuts: s.shortcuts.map((x) => (x.action === action ? { action, key } : x)),
      }));
    } catch (err) {
      console.error('Failed to update shortcut:', err);
    }
  },

  reset: async () => {
    try {
      await window.bridge.resetShortcuts();
      const shortcuts = await window.bridge.getShortcuts();
      set({ shortcuts });
    } catch (err) {
      console.error('Failed to reset shortcuts:', err);
    }
  },

  getBinding: (action) => {
    const s = get().shortcuts.find((x) => x.action === action);
    return s ? s.key : '';
  },
}));
