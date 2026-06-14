import { RotateCcw, Copy, Pin, PinOff, VolumeX, Volume2, X, Trash2, ArrowRight, Moon, Sun, FolderPlus, FolderMinus, Sparkles } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { ContextMenu, type MenuItem } from '@/components/shared/ContextMenu';
import { TAB_GROUP_COLORS } from '@/lib/constants/layout';

interface TabContextMenuProps {
  open: boolean;
  position: { x: number; y: number };
  tabId: string | null;
  onClose: () => void;
}

export function TabContextMenu({ open, position, tabId, onClose }: TabContextMenuProps) {
  const tabs = useBrowserStore((s) => s.tabs);
  const tabGroups = useBrowserStore((s) => s.tabGroups);
  const selectedTabIds = useBrowserStore((s) => s.selectedTabIds);
  const activeTabId = useBrowserStore((s) => s.activeTabId);

  if (!tabId) return null;

  const isInSelection = selectedTabIds.includes(tabId);
  const multiSelectActive = selectedTabIds.length > 1 && isInSelection;
  const activeIds = multiSelectActive ? selectedTabIds : [tabId];
  const currentTab = tabs.find((t) => t.id === tabId);
  const isActive = activeTabId === tabId;
  const isPinned = !!currentTab?.pinned;
  const isAsleep = !!currentTab?.asleep;
  const isMuted = !!currentTab?.muted;
  const groupId = currentTab?.groupId;

  const handleDuplicate = async () => {
    const t = useBrowserStore.getState().tabs.find((x) => x.id === tabId);
    if (!t) return;
    const r = await window.bridge.createTab({ url: t.url, windowId: window.bridge.windowId });
    useBrowserStore.getState().addTab({
      id: r.tabId,
      windowId: window.bridge.windowId,
      url: t.url,
      title: t.title,
      favicon: t.favicon,
      loading: false,
      canGoBack: false,
      canGoForward: false,
      zoomFactor: 1,
      isInternal: t.isInternal,
      groupId: t.groupId ?? null,
    });
    // Insert the duplicate immediately after the original tab — Chrome's
    // duplicate behaviour. addTab appends to the end; reorderTabs moves it.
    const all = useBrowserStore.getState().tabs;
    const origIdx = all.findIndex((x) => x.id === tabId);
    const newIdx = all.findIndex((x) => x.id === r.tabId);
    if (origIdx !== -1 && newIdx !== -1 && newIdx !== origIdx + 1) {
      useBrowserStore.getState().reorderTabs(newIdx, origIdx + 1);
    }
    useBrowserStore.getState().setActiveTab(r.tabId);
    window.bridge.switchTab(r.tabId);
  };

  const close = (id: string) => {
    const wasActive = useBrowserStore.getState().activeTabId === id;
    useBrowserStore.getState().removeTab(id);
    window.bridge.closeTab(id);
    if (wasActive) {
      const next = useBrowserStore.getState().activeTabId;
      if (next) window.bridge.switchTab(next);
    }
  };

  const togglePin = () => {
    const next = !isPinned;
    useBrowserStore.getState().updateTab(tabId, { pinned: next });
    window.bridge.setTabPinned(tabId, next);
  };

  const toggleMute = () => {
    const next = !isMuted;
    // Optimistic local update — main process echoes back via TabUpdated.
    useBrowserStore.getState().updateTab(tabId, { muted: next });
    window.bridge.setTabMuted(tabId, next);
  };

  const addToNewGroup = () => {
    const gid = crypto.randomUUID();
    useBrowserStore.getState().addTabGroup({
      id: gid,
      windowId: window.bridge.windowId,
      title: 'New group',
      color: TAB_GROUP_COLORS[useBrowserStore.getState().tabGroups.length % TAB_GROUP_COLORS.length],
      collapsed: false,
    });
    useBrowserStore.getState().assignTabToGroup(tabId, gid);
  };

  const removeFromGroup = () => {
    useBrowserStore.getState().assignTabToGroup(tabId, null);
  };

  const closeMultiple = (ids: string[]) => {
    const confirmClose = useSettingsStore.getState().settings.confirmCloseMultipleTabs;
    if (confirmClose && ids.length > 1) {
      if (!confirm(`Close all ${ids.length} tabs?`)) return;
    }
    for (const id of ids) {
      useBrowserStore.getState().removeTab(id);
      window.bridge.closeTab(id);
    }
    useBrowserStore.getState().clearTabSelection();
    const next = useBrowserStore.getState().activeTabId;
    if (next) window.bridge.switchTab(next);
  };

  const groupSelected = (ids: string[]) => {
    const gid = crypto.randomUUID();
    useBrowserStore.getState().addTabGroup({
      id: gid,
      windowId: window.bridge.windowId,
      title: 'New group',
      color: TAB_GROUP_COLORS[tabGroups.length % TAB_GROUP_COLORS.length],
      collapsed: false,
    });
    for (const id of ids) {
      useBrowserStore.getState().assignTabToGroup(id, gid);
    }
    useBrowserStore.getState().clearTabSelection();
  };

  const groupItems: MenuItem[] = tabGroups
    .filter((group) => group.id !== groupId)
    .map((group) => ({
      label: `Move to ${group.title}`,
      icon: <span className="h-3 w-3 rounded-full" style={{ backgroundColor: group.color }} />,
      onSelect: () => useBrowserStore.getState().assignTabToGroup(tabId, group.id),
    }));

  const items: MenuItem[] = [
    ...(multiSelectActive
      ? [{
          label: `Close ${activeIds.length} tabs`,
          icon: <X size={14} />,
          onSelect: () => closeMultiple(activeIds),
        } satisfies MenuItem,
        {
          label: `Group ${activeIds.length} tabs`,
          icon: <FolderPlus size={14} />,
          onSelect: () => groupSelected(activeIds),
        } satisfies MenuItem,
        { type: 'separator' } as MenuItem]
      : []),
    {
      label: 'Reload',
      icon: <RotateCcw size={14} />,
      shortcut: 'Ctrl+R',
      onSelect: () => window.bridge.reload(tabId),
    },
    {
      label: 'Duplicate',
      icon: <Copy size={14} />,
      onSelect: handleDuplicate,
    },
    {
      label: isPinned ? 'Unpin tab' : 'Pin tab',
      icon: isPinned ? <PinOff size={14} /> : <Pin size={14} />,
      onSelect: togglePin,
    },
    {
      label: 'Add tab to new group',
      icon: <FolderPlus size={14} />,
      onSelect: addToNewGroup,
    },
    {
      label: 'Smart group unpinned tabs',
      icon: <Sparkles size={14} />,
      onSelect: () => useBrowserStore.getState().autoGroupUnpinnedTabs(),
    },
    ...groupItems,
    ...(groupId
      ? [{
          label: 'Remove from group',
          icon: <FolderMinus size={14} />,
          onSelect: removeFromGroup,
        } satisfies MenuItem]
      : []),
    isAsleep
      ? {
          label: 'Wake tab',
          icon: <Sun size={14} />,
          onSelect: () => window.bridge.wakeTab(tabId),
        }
      : {
          label: 'Sleep tab',
          icon: <Moon size={14} />,
          disabled: isActive,
          onSelect: () => window.bridge.sleepTab(tabId),
        },
    {
      label: isMuted ? 'Unmute site' : 'Mute site',
      icon: isMuted ? <Volume2 size={14} /> : <VolumeX size={14} />,
      onSelect: toggleMute,
    },
    { type: 'separator' },
    {
      label: 'Close tab',
      icon: <X size={14} />,
      shortcut: 'Ctrl+W',
      onSelect: () => close(tabId),
    },
    {
      label: 'Close other tabs',
      icon: <Trash2 size={14} />,
      onSelect: () => {
        const others = useBrowserStore.getState().tabs.filter((t) => t.id !== tabId);
        if (others.length === 0) return;
        const confirmClose = useSettingsStore.getState().settings.confirmCloseMultipleTabs;
        if (confirmClose && others.length > 1) {
          if (!confirm(`Close all other ${others.length} tabs?`)) return;
        }
        for (const t of others) close(t.id);
      },
    },
    {
      label: 'Close tabs to the right',
      icon: <ArrowRight size={14} />,
      onSelect: () => {
        const allTabs = useBrowserStore.getState().tabs;
        const idx = allTabs.findIndex((t) => t.id === tabId);
        if (idx === -1) return;
        const toClose = allTabs.slice(idx + 1);
        if (toClose.length === 0) return;
        const confirmClose = useSettingsStore.getState().settings.confirmCloseMultipleTabs;
        if (confirmClose && toClose.length > 1) {
          if (!confirm(`Close ${toClose.length} tabs to the right?`)) return;
        }
        for (const t of toClose) close(t.id);
      },
    },
  ];

  return <ContextMenu open={open} position={position} onClose={onClose} items={items} width={220} />;
}
