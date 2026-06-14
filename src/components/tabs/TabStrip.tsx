import { useEffect, useRef, useState, useCallback, useMemo, memo } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { TabItem } from './TabItem';
import { NewTabButton } from './NewTabButton';
import { TabContextMenu } from './TabContextMenu';
import { TabGroupChip } from './TabGroupChip';
import { AutoGroupUndoBanner } from './AutoGroupUndoBanner';
import type { Tab, TabGroup } from '@shared/tab-types';

const MIN_TAB_WIDTH = 56;
const MAX_TAB_WIDTH = 240;

export const TabStrip = memo(function TabStrip() {
  const tabs = useBrowserStore((s) => s.tabs);
  const tabGroups = useBrowserStore((s) => s.tabGroups);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const selectedTabIds = useBrowserStore((s) => s.selectedTabIds);
  const reorderTabs = useBrowserStore((s) => s.reorderTabs);
  const assignTabToGroup = useBrowserStore((s) => s.assignTabToGroup);
  const autoGroup = useBrowserStore((s) => s.autoGroupUnpinnedTabs);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [contextMenu, setContextMenu] = useState<{ tabId: string; x: number; y: number } | null>(null);

  // Track strip width for tab sizing (debounced via RAF)
  useEffect(() => {
    if (!containerRef.current) return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setContainerWidth(containerRef.current?.clientWidth ?? 0);
      });
    });
    ro.observe(containerRef.current);
    return () => { cancelAnimationFrame(rafId); ro.disconnect(); };
  }, []);

  // Convert wheel to horizontal scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: true });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const visibleItems = useMemo(
    () => buildVisibleItems(tabs, tabGroups, activeTabId),
    [tabs, tabGroups, activeTabId]
  );
  
  // For reordering, we treat the sequence of items as the source of truth
  const itemsForReorder = visibleItems.map(item => item.type === 'tab' ? item.tab.id : `group-${item.group.id}`);

  const tabCount = visibleItems.filter(i => i.type === 'tab').length || 1;
  const newTabBtnWidth = 30;
  const usableWidth = Math.max(0, containerWidth - newTabBtnWidth);
  // Use precise division without rounding to prevent pixel gaps and jitter
  const computed = usableWidth / tabCount;
  const tabWidth = Math.min(MAX_TAB_WIDTH, Math.max(MIN_TAB_WIDTH, computed || 200));

  const switchTo = useCallback((id: string) => {
    if (activeTabId === id) return;
    useBrowserStore.getState().setActiveTab(id);
    window.bridge.switchTab(id);
  }, [activeTabId]);

  const handleTabActivate = useCallback((id: string, e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) {
      useBrowserStore.getState().toggleTabSelection(id);
      return;
    }
    if (e.shiftKey) {
      useBrowserStore.getState().selectTabRange(id);
      return;
    }
    if (useBrowserStore.getState().selectedTabIds.length > 0) {
      useBrowserStore.getState().clearTabSelection();
    }
    switchTo(id);
  }, [switchTo]);

  const closeTab = useCallback((id: string) => {
    const wasActive = useBrowserStore.getState().activeTabId === id;
    useBrowserStore.getState().removeTab(id);
    window.bridge.closeTab(id);
    if (wasActive) {
      const next = useBrowserStore.getState().activeTabId;
      if (next) window.bridge.switchTab(next);
    }
  }, []);

  const handleContextMenu = useCallback((e: React.MouseEvent, tabId: string) => {
    e.preventDefault();
    setContextMenu({ tabId, x: e.clientX, y: e.clientY });
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
      e.preventDefault();
      useBrowserStore.getState().selectAllTabs();
      return;
    }
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;

    // Find all active tab elements in the DOM
    const tabElements = Array.from(
      containerRef.current?.querySelectorAll('[role="tab"]') || []
    ) as HTMLElement[];

    if (tabElements.length === 0) return;

    const activeIdx = tabElements.findIndex(el => el.getAttribute('aria-selected') === 'true');
    if (activeIdx === -1) return;

    let nextIdx = activeIdx;
    if (e.key === 'ArrowRight') {
      nextIdx = (activeIdx + 1) % tabElements.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (activeIdx - 1 + tabElements.length) % tabElements.length;
    }

    e.preventDefault();
    const nextTabId = tabElements[nextIdx].getAttribute('data-tab-id');
    if (nextTabId) {
      switchTo(nextTabId);
      // Focus the new active tab item
      setTimeout(() => {
        const newActiveEl = containerRef.current?.querySelector(`[data-tab-id="${nextTabId}"]`) as HTMLElement;
        newActiveEl?.focus();
      }, 50);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex items-center h-full">
      <div
        ref={containerRef}
        onKeyDown={handleKeyDown}
        className="flex-1 min-w-0 flex items-center h-full overflow-x-auto scrollbar-none no-drag"
        role="tablist"
        aria-label="Tabs"
      >
        <Reorder.Group
          axis="x"
          values={itemsForReorder}
          onReorder={(newOrder) => {
            // Find what moved
            const movedId = newOrder.find((id, i) => id !== itemsForReorder[i]);
            if (!movedId) return;

            const fromIndex = itemsForReorder.indexOf(movedId);
            const toIndex = newOrder.indexOf(movedId);

            if (movedId.startsWith('group-')) {
              // Group moved: move all its tabs
              const groupId = movedId.replace('group-', '');
              const groupTabs = tabs.filter(t => t.groupId === groupId);
              if (!groupTabs.length) return;
              
              const firstTabIdx = tabs.findIndex(t => t.id === groupTabs[0].id);
              const lastTabIdx = tabs.findIndex(t => t.id === groupTabs[groupTabs.length - 1].id);
              
              // Target position: find the tab before the new position
              const targetNeighborId = newOrder[toIndex + (toIndex > fromIndex ? 0 : -1)];
              let targetIdx = toIndex > fromIndex ? tabs.length : 0;
              
              if (targetNeighborId) {
                if (targetNeighborId.startsWith('group-')) {
                  const targetGroupId = targetNeighborId.replace('group-', '');
                  const targetGroupTabs = tabs.filter(t => t.groupId === targetGroupId);
                  targetIdx = tabs.findIndex(t => t.id === targetGroupTabs[targetGroupTabs.length - 1].id) + 1;
                } else {
                  targetIdx = tabs.findIndex(t => t.id === targetNeighborId) + (toIndex > fromIndex ? 1 : 0);
                }
              }
              
              // Move all tabs of the group
              for (let i = 0; i < groupTabs.length; i++) {
                const currentIdx = tabs.findIndex(t => t.id === groupTabs[i].id);
                reorderTabs(currentIdx, targetIdx > currentIdx ? targetIdx - 1 : targetIdx);
                if (targetIdx <= currentIdx) targetIdx++;
              }
            } else {
              // Tab moved
              const tab = tabs.find(t => t.id === movedId);
              if (!tab) return;

              // Update group assignment based on neighbor
              const prevId = newOrder[toIndex - 1];
              const nextId = newOrder[toIndex + 1];
              
              let newGroupId: string | null = null;
              if (prevId?.startsWith('group-')) {
                newGroupId = prevId.replace('group-', '');
              } else if (prevId) {
                newGroupId = tabs.find(t => t.id === prevId)?.groupId || null;
              } else if (nextId?.startsWith('group-')) {
                // If it's dropped before a group chip, it shouldn't necessarily join it
                newGroupId = null;
              }

              if (tab.groupId !== newGroupId) {
                assignTabToGroup(tab.id, newGroupId);
              }

              // Simple reorder
              const currentIdx = tabs.findIndex(t => t.id === movedId);
              // Calculate target actual index in the tabs array
              let actualToIndex = 0;
              const targetNeighborId = newOrder[toIndex + (toIndex > fromIndex ? 0 : -1)];
              if (targetNeighborId) {
                if (targetNeighborId.startsWith('group-')) {
                  const gId = targetNeighborId.replace('group-', '');
                  const gTabs = tabs.filter(t => t.groupId === gId);
                  actualToIndex = tabs.findIndex(t => t.id === gTabs[gTabs.length - 1].id) + 1;
                } else {
                  actualToIndex = tabs.findIndex(t => t.id === targetNeighborId) + (toIndex > fromIndex ? 1 : 0);
                }
              }
              
              if (currentIdx !== -1 && actualToIndex !== -1 && currentIdx !== actualToIndex) {
                reorderTabs(currentIdx, actualToIndex > currentIdx ? actualToIndex - 1 : actualToIndex);
              }
            }
          }}
          className="flex items-center h-full"
          as="div"
        >
          <AnimatePresence initial={false}>
            {visibleItems.map((item) => {
              if (item.type === 'group') {
                const activeInGroup = tabs.some((tab) => tab.groupId === item.group.id && tab.id === activeTabId);
                return (
                  <Reorder.Item
                    key={`group-${item.group.id}`}
                    value={`group-${item.group.id}`}
                    as="div"
                    className="h-full flex items-center"
                    initial={{ opacity: 0, scaleX: 0 }}
                    animate={{ opacity: 1, scaleX: 1 }}
                    exit={{ opacity: 0, scaleX: 0 }}
                    transition={{ duration: 0.12 }}
                    style={{ transformOrigin: 'left' }}
                  >
                    <TabGroupChip group={item.group} active={activeInGroup} />
                  </Reorder.Item>
                );
              }

              const tab = item.tab;
              return (
                  <Reorder.Item
                    key={tab.id}
                    value={tab.id}
                    as="div"
                    layout
                    className="h-full flex items-center"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ scaleX: 0, opacity: 0 }}
                    transition={{ duration: 0.1, ease: [0.2, 0.8, 0.2, 1] }}
                    style={{ width: tabWidth, flexShrink: 0, transformOrigin: 'left' }}
                  whileDrag={{ zIndex: 50 }}
                  onDragEnd={async (_e, info) => {
                    if (tabs.length > 1 && Math.abs(info.offset.y) > 60) {
                      const wasActive = useBrowserStore.getState().activeTabId === tab.id;
                      useBrowserStore.getState().removeTab(tab.id);
                      try {
                        await window.bridge.tearOutTab(tab.id);
                      } catch (err) {
                        console.warn('Failed to tear out tab:', err);
                      }
                      if (wasActive) {
                        const next = useBrowserStore.getState().activeTabId;
                        if (next) window.bridge.switchTab(next);
                      }
                    }
                  }}
                >
                  <TabItem
                    tab={tab}
                    isActive={tab.id === activeTabId}
                    isSelected={selectedTabIds.includes(tab.id)}
                    onActivate={handleTabActivate}
                    onClose={closeTab}
                    onContextMenu={handleContextMenu}
                  />
                </Reorder.Item>
              );
            })}
          </AnimatePresence>
        </Reorder.Group>
        <button
          onClick={() => autoGroup()}
          className="no-drag ml-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-accent-500 hover:scale-105 active:scale-95 transition duration-150 shrink-0"
          title="Smart Group Tabs"
          aria-label="Smart Group Tabs"
        >
          <Sparkles size={14} />
        </button>
        <NewTabButton />
      </div>

      <TabContextMenu
        open={!!contextMenu}
        position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : { x: 0, y: 0 }}
        tabId={contextMenu?.tabId ?? null}
        onClose={() => setContextMenu(null)}
      />
      <AutoGroupUndoBanner />
    </div>
  );
});

type VisibleTabItem =
  | { type: 'group'; group: TabGroup }
  | { type: 'tab'; tab: Tab };

function buildVisibleItems(
  tabs: Tab[],
  groups: TabGroup[],
  activeTabId: string | null,
): VisibleTabItem[] {
  const byId = new Map(groups.map((group) => [group.id, group]));
  const emittedGroups = new Set<string>();
  const items: VisibleTabItem[] = [];

  for (const tab of tabs) {
    const group = tab.groupId ? byId.get(tab.groupId) : undefined;
    if (!group) {
      items.push({ type: 'tab', tab });
      continue;
    }

    if (!emittedGroups.has(group.id)) {
      emittedGroups.add(group.id);
      items.push({ type: 'group', group });
    }

    if (!group.collapsed || tab.id === activeTabId) {
      items.push({ type: 'tab', tab });
    }
  }

  return items;
}
