import { create } from 'zustand';
import type { PasskeyEntry } from '@shared/tab-types';

interface PasskeyStore {
  saved: PasskeyEntry[];
  prompt: { txId: string; rpId: string; userName: string; userDisplayName: string } | null;
  promptVisible: boolean;
  selectPrompt: { txId: string; rpId: string; credentials: PasskeyEntry[] } | null;
  selectPromptVisible: boolean;

  refresh: () => Promise<void>;
  deletePasskey: (id: number) => Promise<void>;
  confirmSave: (confirm: boolean, useNative?: boolean) => Promise<void>;
  confirmSelect: (credentialId: string | null) => Promise<void>;
}

export const usePasskeyStore = create<PasskeyStore>((set, get) => ({
  saved: [],
  prompt: null,
  promptVisible: false,
  selectPrompt: null,
  selectPromptVisible: false,

  refresh: async () => {
    try {
      const passkeys = await window.bridge.getPasskeys();
      set({ saved: passkeys });
    } catch (err) {
      console.error('Failed to load passkeys:', err);
    }
  },

  deletePasskey: async (id: number) => {
    try {
      await window.bridge.deletePasskey(id);
      set((s) => ({ saved: s.saved.filter((p) => p.id !== id) }));
    } catch (err) {
      console.error('Failed to delete passkey:', err);
    }
  },

  confirmSave: async (confirm: boolean, useNative?: boolean) => {
    const p = get().prompt;
    if (!p) return;
    try {
      await window.bridge.confirmPasskeySave(p.txId, confirm, useNative);
      await get().refresh();
      set({ prompt: null, promptVisible: false });
    } catch (err) {
      console.error('Failed to confirm passkey save:', err);
    }
  },

  confirmSelect: async (credentialId: string | null) => {
    const p = get().selectPrompt;
    if (!p) return;
    try {
      await window.bridge.confirmPasskeySelect(p.txId, credentialId);
      set({ selectPrompt: null, selectPromptVisible: false });
    } catch (err) {
      console.error('Failed to confirm passkey select:', err);
    }
  },
}));
