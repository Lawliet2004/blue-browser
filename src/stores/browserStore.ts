import { create } from 'zustand';
import type { Tab, TabGroup } from '@shared/tab-types';
import { isInternalUrl } from '@/lib/url';

interface BrowserState {
  tabs: Tab[];
  tabGroups: TabGroup[];
  activeTabId: string | null;
  isMaximized: boolean;
  isFullScreen: boolean;
  findBarOpen: boolean;
  translateOpen: boolean;
  castOpen: boolean;

  setTabs: (t: Tab[]) => void;
  addTab: (tab: Tab) => void;
  removeTab: (id: string) => void;
  setActiveTab: (id: string | null) => void;
  updateTab: (id: string, partial: Partial<Tab>) => void;
  reorderTabs: (fromIndex: number, toIndex: number) => void;

  setTabGroups: (g: TabGroup[]) => void;
  addTabGroup: (g: TabGroup) => void;
  removeTabGroup: (id: string) => void;
  updateTabGroup: (id: string, partial: Partial<TabGroup>) => void;
  assignTabToGroup: (tabId: string, groupId: string | null) => void;
  closeTabGroup: (groupId: string) => Promise<string[]>;

  setWindowState: (s: { isMaximized: boolean; isFullScreen: boolean }) => void;
  setFindBarOpen: (v: boolean) => void;
  setTranslateOpen: (v: boolean) => void;
  setCastOpen: (v: boolean) => void;

  prevTabGroupsSnapshot: Array<{ tabId: string; groupId: string | null }> | null;
  undoBannerVisible: boolean;
  setUndoBannerVisible: (v: boolean) => void;
  saveTabGroupsSnapshot: () => void;
  restoreTabGroupsSnapshot: () => void;
  autoGroupUnpinnedTabs: (apiKey?: string, provider?: 'openai' | 'anthropic') => Promise<void>;

  sidePanelOpen: boolean;
  sidePanelView: 'bookmarks' | 'reading-list' | 'history' | 'ai';
  setSidePanelOpen: (v: boolean) => void;
  setSidePanelView: (v: 'bookmarks' | 'reading-list' | 'history' | 'ai') => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (v: boolean) => void;
  stacksPanelOpen: boolean;
  setStacksPanelOpen: (v: boolean) => void;
  splitTabId: string | null;
  setSplitTabId: (id: string | null) => void;

  selectedTabIds: string[];
  selectionAnchorId: string | null;
  toggleTabSelection: (id: string) => void;
  selectTabRange: (id: string) => void;
  clearTabSelection: () => void;
  selectAllTabs: () => void;

  pendingTabUpdates: Map<string, Partial<Tab>>;
}


export const useBrowserStore = create<BrowserState>((set, get) => ({
  tabs: [],
  tabGroups: [],
  activeTabId: null,
  isMaximized: false,
  isFullScreen: false,
  findBarOpen: false,
  translateOpen: false,
  castOpen: false,
  sidePanelOpen: false,
  sidePanelView: 'bookmarks',
  commandPaletteOpen: false,
  stacksPanelOpen: false,
  splitTabId: null,
  selectedTabIds: [],
  selectionAnchorId: null,
  pendingTabUpdates: new Map(),

  setTabs: (tabs) => set({ tabs }),
  addTab: (tab) =>
    set((s) => {
      const pending = s.pendingTabUpdates.get(tab.id);
      let finalTab = tab;
      if (pending) {
        finalTab = { ...tab, ...pending };
        if (pending.url !== undefined) finalTab.isInternal = isInternalUrl(pending.url);
      }
      const newPending = new Map(s.pendingTabUpdates);
      newPending.delete(tab.id);
      return {
        tabs: [...s.tabs, finalTab],
        pendingTabUpdates: newPending,
      };
    }),
  setSidePanelOpen: (v) => set({ sidePanelOpen: v }),
  setSidePanelView: (v) => set({ sidePanelView: v }),
  setCommandPaletteOpen: (v) => set({ commandPaletteOpen: v }),
  setStacksPanelOpen: (v) => set({ stacksPanelOpen: v }),
  setSplitTabId: (id) => set({ splitTabId: id }),
  toggleTabSelection: (id) =>
    set((s) => {
      const has = s.selectedTabIds.includes(id);
      return {
        selectedTabIds: has
          ? s.selectedTabIds.filter((sid) => sid !== id)
          : [...s.selectedTabIds, id],
        selectionAnchorId: id,
      };
    }),
  selectTabRange: (id) =>
    set((s) => {
      const anchor = s.selectionAnchorId;
      if (!anchor) return { selectedTabIds: [id], selectionAnchorId: id };
      const allTabs = s.tabs.map((t) => t.id);
      const anchorIdx = allTabs.indexOf(anchor);
      const clickIdx = allTabs.indexOf(id);
      if (anchorIdx === -1 || clickIdx === -1) return { selectedTabIds: [id], selectionAnchorId: id };
      const start = Math.min(anchorIdx, clickIdx);
      const end = Math.max(anchorIdx, clickIdx);
      const range = allTabs.slice(start, end + 1);
      return { selectedTabIds: range, selectionAnchorId: anchor };
    }),
  clearTabSelection: () => set({ selectedTabIds: [], selectionAnchorId: null }),
  selectAllTabs: () =>
    set((s) => ({
      selectedTabIds: s.tabs.map((t) => t.id),
      selectionAnchorId: null,
    })),
  removeTab: (id) =>
    set((s) => {
      const idx = s.tabs.findIndex((t) => t.id === id);
      if (idx < 0) return {};
      const newTabs = s.tabs.filter((t) => t.id !== id);
      const usedGroups = new Set(newTabs.map((t) => t.groupId).filter(Boolean));
      let newActive = s.activeTabId;
      if (s.activeTabId === id) {
        newActive = newTabs[idx]?.id || newTabs[idx - 1]?.id || newTabs[0]?.id || null;
      }
      const newPending = new Map(s.pendingTabUpdates);
      newPending.delete(id);
      return {
        tabs: newTabs,
        activeTabId: newActive,
        tabGroups: s.tabGroups.filter((g) => usedGroups.has(g.id)),
        selectedTabIds: s.selectedTabIds.filter((sid) => sid !== id),
        selectionAnchorId: s.selectionAnchorId === id ? null : s.selectionAnchorId,
        pendingTabUpdates: newPending,
      };
    }),
  setActiveTab: (id) => set({ activeTabId: id }),
  updateTab: (id, partial) =>
    set((s) => {
      const exists = s.tabs.some((t) => t.id === id);
      if (!exists) {
        const pending = new Map(s.pendingTabUpdates);
        pending.set(id, { ...pending.get(id), ...partial });
        return { pendingTabUpdates: pending };
      }
      return {
        tabs: s.tabs.map((t) => {
          if (t.id !== id) return t;
          const merged = { ...t, ...partial };
          if (partial.url !== undefined) merged.isInternal = isInternalUrl(partial.url);
          return merged;
        }),
      };
    }),
  reorderTabs: (from, to) =>
    set((s) => {
      const arr = [...s.tabs];
      const [m] = arr.splice(from, 1);
      arr.splice(to, 0, m);
      return { tabs: arr };
    }),

  setTabGroups: (tabGroups) => set({ tabGroups }),
  addTabGroup: async (g) => {
    try { await window.bridge.upsertTabGroup(g); } catch (err) { console.error('Failed to add tab group:', err); }
    set((s) => ({ tabGroups: [...s.tabGroups, g] }));
  },
  removeTabGroup: async (id) => {
    try { await window.bridge.deleteTabGroup(id); } catch (err) { console.error('Failed to remove tab group:', err); }
    set((s) => ({
      tabGroups: s.tabGroups.filter((g) => g.id !== id),
      tabs: s.tabs.map((t) => (t.groupId === id ? { ...t, groupId: null } : t)),
    }));
  },
  updateTabGroup: async (id, partial) => {
    const g = get().tabGroups.find((tg) => tg.id === id);
    if (g) { try { await window.bridge.upsertTabGroup({ ...g, ...partial }); } catch (err) { console.error('Failed to update tab group:', err); } }
    set((s) => ({
      tabGroups: s.tabGroups.map((tg) => (tg.id === id ? { ...tg, ...partial } : tg)),
    }));
  },
  assignTabToGroup: async (tabId, groupId) => {
    const s = get();
    const updatedTabs = s.tabs.map((t) => (t.id === tabId ? { ...t, groupId } : t));
    const usedGroups = new Set(updatedTabs.map((t) => t.groupId).filter(Boolean));
    for (const g of s.tabGroups) {
      if (!usedGroups.has(g.id)) { try { await window.bridge.deleteTabGroup(g.id); } catch (err) { console.error('Failed to delete tab group:', err); } }
    }
    set({ tabs: updatedTabs, tabGroups: s.tabGroups.filter((g) => usedGroups.has(g.id)) });
  },
  closeTabGroup: async (groupId) => {
    try { await window.bridge.deleteTabGroup(groupId); } catch (err) { console.error('Failed to close tab group:', err); }
    const s = get();
    const closedIds = s.tabs.filter((t) => t.groupId === groupId).map((t) => t.id);
    if (!closedIds.length) {
      set({ tabGroups: s.tabGroups.filter((g) => g.id !== groupId) });
      return closedIds;
    }
    const closed = new Set(closedIds);
    const remainingTabs = s.tabs.filter((t) => !closed.has(t.id));
    let activeTabId = s.activeTabId;
    if (activeTabId && closed.has(activeTabId)) {
      activeTabId = remainingTabs[0]?.id ?? null;
    }
    set({
      tabs: remainingTabs,
      tabGroups: s.tabGroups.filter((g) => g.id !== groupId),
      activeTabId,
    });
    return closedIds;
  },

  setWindowState: ({ isMaximized, isFullScreen }) => set({ isMaximized, isFullScreen }),
  setFindBarOpen: (v) => set({ findBarOpen: v }),
  setTranslateOpen: (v: boolean) => set({ translateOpen: v }),
  setCastOpen: (v: boolean) => set({ castOpen: v }),

  prevTabGroupsSnapshot: null,
  undoBannerVisible: false,
  setUndoBannerVisible: (v) => set({ undoBannerVisible: v }),
  saveTabGroupsSnapshot: () => {
    const { tabs } = get();
    const snapshot = tabs.map((t) => ({ tabId: t.id, groupId: t.groupId ?? null }));
    set({ prevTabGroupsSnapshot: snapshot });
  },
  restoreTabGroupsSnapshot: async () => {
    const { prevTabGroupsSnapshot, tabs, tabGroups } = get();
    if (!prevTabGroupsSnapshot) return;

    const groupMap = new Map(prevTabGroupsSnapshot.map(s => [s.tabId, s.groupId]));
    const updatedTabs = tabs.map(t => ({
      ...t,
      groupId: groupMap.has(t.id) ? groupMap.get(t.id)! : t.groupId,
    }));
    const usedGroups = new Set(updatedTabs.map(t => t.groupId).filter(Boolean));

    for (const g of tabGroups) {
      if (!usedGroups.has(g.id)) {
        try { await window.bridge.deleteTabGroup(g.id); } catch (err) { console.error('Failed to delete tab group:', err); }
      }
    }

    set({
      tabs: updatedTabs,
      tabGroups: tabGroups.filter(g => usedGroups.has(g.id)),
      prevTabGroupsSnapshot: null,
      undoBannerVisible: false,
    });
  },
  autoGroupUnpinnedTabs: async (apiKey, provider) => {
    const { tabs } = get();
    const unpinned = tabs.filter((t) => !t.pinned && !t.isInternal);
    if (unpinned.length === 0) return;

    const snapshot = tabs.map((t) => ({ tabId: t.id, groupId: t.groupId ?? null }));
    set({ prevTabGroupsSnapshot: snapshot, undoBannerVisible: true });

    const generateGroupId = () => crypto.randomUUID();
    const colors = ['#1a73e8', '#d93025', '#f9ab00', '#0b8043', '#fa903e', '#a142f4', '#ff63b1', '#00acc1'];

    const newGroups: TabGroup[] = [];
    const tabGroupAssignments = new Map<string, string>();

    if (apiKey && provider) {
      try {
        const { generateAIResponse } = await import('@/lib/aiService');
        const tabListStr = JSON.stringify(unpinned.map(t => ({ id: t.id, title: t.title || 'New Tab', url: t.url })));
        const prompt = `You are a tab categorization engine. Categorize these browser tabs into logical groups. Assign a group title, an HSL-friendly color from these exact choices: blue (#1a73e8), red (#d93025), yellow (#f9ab00), green (#0b8043), orange (#fa903e), purple (#a142f4), pink (#ff63b1), cyan (#00acc1), and a list of tab IDs.
Tabs to group: ${tabListStr}
Return ONLY a raw JSON array matching this exact format:
[
  { "title": "Development", "color": "#a142f4", "tabIds": ["tab-id-1", "tab-id-2"] }
]`;
        const res = await generateAIResponse(prompt, { provider, apiKey });
        const cleanJson = res.replace(/```json/gi, '').replace(/```/g, '').trim();
        const clusters: Array<{ title: string; color: string; tabIds: string[] }> = JSON.parse(cleanJson);
        
        if (Array.isArray(clusters)) {
          for (const cluster of clusters) {
            if (!cluster.tabIds || cluster.tabIds.length === 0) continue;
            const gid = generateGroupId();
            newGroups.push({
              id: gid,
              windowId: window.bridge.windowId,
              title: cluster.title || 'Group',
              color: cluster.color || colors[Math.floor(Math.random() * colors.length)],
              collapsed: false,
            });
            for (const tid of cluster.tabIds) {
              tabGroupAssignments.set(tid, gid);
            }
          }
        }
      } catch (err) {
        console.error('AI Auto-Grouping failed, falling back to heuristics:', err);
      }
    }

    if (newGroups.length === 0) {
      const categorized = new Map<string, string[]>();
      const getHeuristicCategory = (title: string, url: string): string => {
        const t = (title + ' ' + url).toLowerCase();
        if (t.includes('github.com') || t.includes('stackoverflow.com') || t.includes('localhost') || t.includes('gitlab.com') || t.includes('developer.') || t.includes('codepen.io')) {
          return 'Development';
        }
        if (t.includes('reddit.com') || t.includes('twitter.com') || t.includes('x.com') || t.includes('facebook.com') || t.includes('instagram.com') || t.includes('linkedin.com')) {
          return 'Social';
        }
        if (t.includes('youtube.com') || t.includes('netflix.com') || t.includes('spotify.com') || t.includes('twitch.tv')) {
          return 'Entertainment';
        }
        if (t.includes('wikipedia.org') || t.includes('arxiv.org') || t.includes('medium.com') || t.includes('/search') || t.includes('google.com/search')) {
          return 'Research';
        }
        if (t.includes('amazon.com') || t.includes('ebay.com') || t.includes('aliexpress.com') || t.includes('shopify.com')) {
          return 'Shopping';
        }
        try {
          const u = new URL(url);
          const domain = u.hostname.replace(/^www\./i, '');
          return domain.substring(0, 1).toUpperCase() + domain.substring(1);
        } catch {
          return 'General';
        }
      };

      for (const tab of unpinned) {
        const category = getHeuristicCategory(tab.title || '', tab.url);
        const list = categorized.get(category) || [];
        list.push(tab.id);
        categorized.set(category, list);
      }

      let colorIdx = 0;
      for (const [category, tabIds] of categorized.entries()) {
        if (tabIds.length === 1 && (category !== 'Development' && category !== 'Social' && category !== 'Entertainment' && category !== 'Research' && category !== 'Shopping')) {
          continue;
        }
        const gid = generateGroupId();
        newGroups.push({
          id: gid,
          windowId: window.bridge.windowId,
          title: category,
          color: colors[colorIdx % colors.length],
          collapsed: false,
        });
        colorIdx++;
        for (const tid of tabIds) {
          tabGroupAssignments.set(tid, gid);
        }
      }
    }

    if (newGroups.length > 0) {
      for (const g of newGroups) {
        try { await window.bridge.upsertTabGroup(g); } catch (err) { console.error('Failed to upsert tab group:', err); }
      }
      set((s) => {
        const updatedTabs = s.tabs.map((t) => {
          const gid = tabGroupAssignments.get(t.id);
          return gid !== undefined ? { ...t, groupId: gid } : t;
        });
        return { tabs: updatedTabs, tabGroups: [...s.tabGroups, ...newGroups] };
      });
    }
  },
}));

export function getActiveTab(): Tab | undefined {
  const { tabs, activeTabId } = useBrowserStore.getState();
  return tabs.find((t) => t.id === activeTabId);
}
