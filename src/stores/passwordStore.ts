import { create } from 'zustand';
import type { PasswordEntry, PasswordSavePrompt } from '@shared/tab-types';

interface PasswordStore {
  saved: PasswordEntry[];
  searchQuery: string;
  prompt: PasswordSavePrompt | null;
  promptVisible: boolean;

  refresh: () => Promise<void>;
  search: (q: string) => Promise<void>;
  deletePassword: (id: number) => Promise<void>;
  dismissPrompt: () => void;
  acceptPrompt: () => Promise<void>;
}

export const usePasswordStore = create<PasswordStore>((set, get) => ({
  saved: [],
  searchQuery: '',
  prompt: null,
  promptVisible: false,

  refresh: async () => {
    try {
      const passwords = await window.bridge.getAllPasswords();
      set({ saved: passwords });
    } catch (err) {
      console.error('Failed to load passwords:', err);
    }
  },

  search: async (q: string) => {
    set({ searchQuery: q });
    if (!q.trim()) {
      get().refresh();
      return;
    }
    try {
      const results = await window.bridge.searchPasswords({ query: q });
      set({ saved: results });
    } catch (err) {
      console.error('Failed to search passwords:', err);
    }
  },

  deletePassword: async (id: number) => {
    try {
      await window.bridge.deletePassword(id);
      set((s) => ({ saved: s.saved.filter((p) => p.id !== id) }));
    } catch (err) {
      console.error('Failed to delete password:', err);
    }
  },

  dismissPrompt: () => set({ prompt: null, promptVisible: false }),

  acceptPrompt: async () => {
    const p = get().prompt;
    if (!p) return;
    try {
      if (p.isUpdate && p.existingId) {
        await window.bridge.updatePassword({
          id: p.existingId,
          passwordValue: p.passwordValue,
          usernameValue: p.usernameValue,
        });
      } else {
        await window.bridge.savePassword({
          origin: p.origin,
          actionUrl: p.actionUrl,
          usernameElement: '',
          passwordElement: '',
          usernameValue: p.usernameValue,
          passwordValue: p.passwordValue,
          displayName: p.origin,
          avatarUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(p.origin)}&sz=32`,
        });
      }
      await get().refresh();
      set({ prompt: null, promptVisible: false });
    } catch (err) {
      console.error('Failed to save/update password:', err);
    }
  },
}));
