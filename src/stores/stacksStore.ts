import { create } from 'zustand';

export interface Stack {
  id: string;
  name: string;
  createdAt: number;
  tabs: Array<{ url: string; title: string; favicon?: string | null }>;
}

interface StacksState {
  stacks: Stack[];
  refresh: () => void;
  saveStack: (name: string, tabs: Array<{ url: string; title: string; favicon?: string | null }>) => void;
  restoreStack: (id: string) => Promise<void>;
  removeStack: (id: string) => void;
}

export const useStacksStore = create<StacksState>((set, get) => ({
  stacks: [],

  refresh: () => {
    try {
      const data = localStorage.getItem('tab-stacks');
      const stacks = data ? JSON.parse(data) : [];
      set({ stacks });
    } catch (err) {
      console.error('[StacksStore] failed to refresh:', err);
    }
  },

  saveStack: (name, tabs) => {
    try {
      const newStack: Stack = {
        id: crypto.randomUUID(),
        name,
        createdAt: Date.now(),
        tabs,
      };
      const current = get().stacks;
      const updated = [newStack, ...current];
      localStorage.setItem('tab-stacks', JSON.stringify(updated));
      set({ stacks: updated });
    } catch (err) {
      console.error('[StacksStore] failed to save stack:', err);
    }
  },

  restoreStack: async (id) => {
    try {
      const stack = get().stacks.find((s) => s.id === id);
      if (!stack) return;
      for (const tab of stack.tabs) {
        await window.bridge.requestNewTab(tab.url);
      }
    } catch (err) {
      console.error('[StacksStore] failed to restore stack:', err);
    }
  },

  removeStack: (id) => {
    try {
      const updated = get().stacks.filter((s) => s.id !== id);
      localStorage.setItem('tab-stacks', JSON.stringify(updated));
      set({ stacks: updated });
    } catch (err) {
      console.error('[StacksStore] failed to remove stack:', err);
    }
  },
}));
