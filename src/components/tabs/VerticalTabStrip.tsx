import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, Reorder, useMotionValue, useMotionValueEvent, animate } from 'framer-motion';
import { Plus, PanelLeftClose, PanelLeft, Search, X } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { VerticalTabItem } from './VerticalTabItem';
import { TabContextMenu } from './TabContextMenu';
import { TabGroupChip } from './TabGroupChip';
import { Tooltip } from '@/components/shared/Tooltip';
import type { Tab, TabGroup } from '@shared/tab-types';
import { cn } from '@/lib/cn';
import {
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_COLLAPSE_SNAP_THRESHOLD,
  clampSidebarWidth,
  isCollapsedWidth,
  targetWidthFor,
} from './sidebarWidth';

const SMOOTH_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
const SNAPPY_EASE: [number, number, number, number] = [0.2, 0.8, 0.2, 1];

interface VerticalTabStripProps {
  onWidthChange: (width: number) => void;
}

export function VerticalTabStrip({ onWidthChange }: VerticalTabStripProps) {
  const tabs = useBrowserStore((s) => s.tabs);
  const tabGroups = useBrowserStore((s) => s.tabGroups);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const selectedTabIds = useBrowserStore((s) => s.selectedTabIds);
  const reorderTabs = useBrowserStore((s) => s.reorderTabs);

  const sidebarWidthSetting = useSettingsStore((s) => s.settings.sidebarWidth);
  const sidebarCollapsed = useSettingsStore((s) => s.settings.sidebarCollapsed);
  const verticalTabScrollBehavior = useSettingsStore((s) => s.settings.verticalTabScrollBehavior || 'scroll');
  const setSetting = useSettingsStore((s) => s.set);

  const listRef = useRef<HTMLDivElement>(null);
  const [contextMenu, setContextMenu] = useState<{ tabId: string; x: number; y: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchFocusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [scrollShadow, setScrollShadow] = useState<{ top: boolean; bottom: boolean }>({ top: false, bottom: false });

  // Whether we are currently being dragged to resize
  const isDraggingRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{ lastWidth: number; rafId: number | null } | null>(null);
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Single source of truth for the sidebar's visual width. Both the
  // collapse/expand animation and drag-to-resize drive THIS value, and the
  // aside element binds its width to it — eliminating the previous competing
  // drivers (animate prop + unused motion value + CSS vars) that caused jitter.
  const motionWidth = useMotionValue(sidebarCollapsed ? SIDEBAR_COLLAPSED_WIDTH : sidebarWidthSetting);

  // Whether we show the icon-rail (collapsed) view.
  const [isVisuallyCollapsed, setIsVisuallyCollapsed] = useState(sidebarCollapsed);
  const visuallyCollapsedRef = useRef(sidebarCollapsed);

  // Last IPC value sent to avoid redundant calls
  const lastSentWidthRef = useRef<number>(-1);
  const lastIpcTimeRef = useRef<number>(0);

  // ─── IPC throttling ────────────────────────────────────────────────────────
  const scheduleWidthUpdate = useCallback((width: number) => {
    if (!Number.isFinite(width)) return;
    // Zod schema requires .int() — always floor to a safe integer
    const intWidth = Math.floor(width);
    if (intWidth < 0 || intWidth > 2000) return; // schema max
    if (intWidth === lastSentWidthRef.current) return;
    // Throttle IPC to ~60fps during animation. The BVM bounds cache prevents
    // redundant native setBounds calls if the integer value hasn't changed.
    const now = performance.now();
    if (now - lastIpcTimeRef.current < 16) return;
    lastIpcTimeRef.current = now;
    lastSentWidthRef.current = intWidth;
    onWidthChange(intWidth);
  }, [onWidthChange]);

  // ─── Single change subscription: the ONLY place that reacts to width ──────
  // Drives the CSS var consumed by the layout, throttled native IPC, and the
  // icon-rail flip. Fired by both the animate() effect and drag .set().
  useMotionValueEvent(motionWidth, 'change', (v) => {
    const w = Math.floor(v);
    document.documentElement.style.setProperty('--sidebar-visual-width', `${w}px`);
    scheduleWidthUpdate(w);
    const collapsed = isCollapsedWidth(w);
    if (collapsed !== visuallyCollapsedRef.current) {
      visuallyCollapsedRef.current = collapsed;
      setIsVisuallyCollapsed(collapsed);
    }
  });

  // ─── Animate the width to the target when the setting changes ─────────────
  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-width', `${sidebarWidthSetting}px`);
    const target = targetWidthFor(sidebarCollapsed, sidebarWidthSetting);
    if (isDraggingRef.current) {
      motionWidth.set(target);
      return;
    }
    document.documentElement.classList.add('sidebar-animating');
    const controls = animate(motionWidth, target, {
      duration: 0.22,
      ease: SMOOTH_EASE,
      onComplete: () => {
        document.documentElement.classList.remove('sidebar-animating');
        // Final exact flush — the 60fps IPC throttle can drop the last frame.
        lastSentWidthRef.current = target;
        onWidthChange(target);
      },
    });
    return () => controls.stop();
  }, [sidebarCollapsed, sidebarWidthSetting, motionWidth, onWidthChange]);

  // ─── Scroll to active tab ─────────────────────────────────────────────────
  useEffect(() => {
    if (!activeTabId) return;
    tabRefs.current[activeTabId]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeTabId]);

  // ─── Tab splits ──────────────────────────────────────────────────────────
  const { pinnedTabs, unpinnedTabs } = useMemo(() => {
    const pinned: Tab[] = [];
    const unpinned: Tab[] = [];
    for (const tab of tabs) {
      (tab.pinned ? pinned : unpinned).push(tab);
    }
    return { pinnedTabs: pinned, unpinnedTabs: unpinned };
  }, [tabs]);

  const filteredUnpinned = useMemo(() => {
    if (!searchQuery.trim()) return unpinnedTabs;
    const q = searchQuery.toLowerCase();
    return unpinnedTabs.filter(
      (t) => t.title?.toLowerCase().includes(q) || t.url.toLowerCase().includes(q),
    );
  }, [unpinnedTabs, searchQuery]);

  const visibleUnpinnedItems = useMemo(
    () => buildVisibleItems(filteredUnpinned, tabGroups, activeTabId, !!searchQuery.trim()),
    [filteredUnpinned, tabGroups, activeTabId, searchQuery],
  );

  const visibleUnpinnedTabs = useMemo(
    () => visibleUnpinnedItems.filter((item): item is { type: 'tab'; tab: Tab } => item.type === 'tab').map((item) => item.tab),
    [visibleUnpinnedItems],
  );

  const filteredPinned = useMemo(() => {
    if (!searchQuery.trim()) return pinnedTabs;
    const q = searchQuery.toLowerCase();
    return pinnedTabs.filter(
      (t) => t.title?.toLowerCase().includes(q) || t.url.toLowerCase().includes(q),
    );
  }, [pinnedTabs, searchQuery]);

  // ─── Tab actions ──────────────────────────────────────────────────────────
  const switchTo = useCallback((id: string) => {
    if (activeTabId === id) return;
    useBrowserStore.getState().setActiveTab(id);
    window.bridge.switchTab(id);
  }, [activeTabId]);

  const handleTabActivate = useCallback((id: string, e: React.MouseEvent | React.KeyboardEvent) => {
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
    useBrowserStore.getState().removeTab(id);
    window.bridge.closeTab(id);
    const next = useBrowserStore.getState().activeTabId;
    if (next) window.bridge.switchTab(next);
  }, []);

  const addNewTab = useCallback(async () => {
    const r = await window.bridge.createTab({ url: 'chrome://newtab', windowId: window.bridge.windowId });
    useBrowserStore.getState().addTab({
      id: r.tabId, windowId: window.bridge.windowId, url: 'chrome://newtab', title: 'New Tab', favicon: null,
      loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: true,
    });
    useBrowserStore.getState().setActiveTab(r.tabId);
  }, []);

  // ─── Keyboard navigation ──────────────────────────────────────────────────
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
      e.preventDefault();
      useBrowserStore.getState().selectAllTabs();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;

    const tabElements = Array.from(
      listRef.current?.querySelectorAll('[role="tab"]') || []
    ) as HTMLElement[];

    if (tabElements.length === 0) return;

    const activeIdx = tabElements.findIndex(el => el.getAttribute('aria-selected') === 'true');
    if (activeIdx === -1) return;

    let nextIdx = activeIdx;
    if (e.key === 'ArrowDown') {
      nextIdx = (activeIdx + 1) % tabElements.length;
    } else if (e.key === 'ArrowUp') {
      nextIdx = (activeIdx - 1 + tabElements.length) % tabElements.length;
    }

    e.preventDefault();
    const nextTabId = tabElements[nextIdx].getAttribute('data-tab-id');
    if (nextTabId) {
      switchTo(nextTabId);
      setTimeout(() => {
        const newActiveEl = listRef.current?.querySelector(`[data-tab-id="${nextTabId}"]`) as HTMLElement;
        newActiveEl?.focus();
      }, 50);
    }
  };

  // ─── Scroll shadow ────────────────────────────────────────────────────────
  const updateScrollShadow = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setScrollShadow({
      top: el.scrollTop > 4,
      bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 4,
    });
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    updateScrollShadow();
    el.addEventListener('scroll', updateScrollShadow, { passive: true });
    const ro = new ResizeObserver(updateScrollShadow);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateScrollShadow);
      ro.disconnect();
    };
  }, [updateScrollShadow]);

  // ─── Drag-to-resize ──────────────────────────────────────────────────────
  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!isDraggingRef.current || !dragStateRef.current) return;
    const nextWidth = clampSidebarWidth(e.clientX);
    dragStateRef.current.lastWidth = nextWidth;
    if (dragStateRef.current.rafId != null) return;
    dragStateRef.current.rafId = requestAnimationFrame(() => {
      const state = dragStateRef.current;
      if (!state) return;
      state.rafId = null;
      document.documentElement.style.setProperty('--sidebar-width', `${state.lastWidth}px`);
      // Single source of truth: the change subscription handles --sidebar-visual-width,
      // throttled native IPC, and the icon-rail flip.
      motionWidth.set(state.lastWidth);
    });
  }, [motionWidth]);

  const stopDragging = useCallback(() => {
    if (!isDraggingRef.current || !dragStateRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    document.documentElement.classList.remove('sidebar-animating');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';

    const { lastWidth, rafId } = dragStateRef.current;
    if (rafId != null) cancelAnimationFrame(rafId);
    dragStateRef.current = null;

    document.removeEventListener('pointermove', handlePointerMove);
    document.removeEventListener('pointerup', stopDragging);
    document.removeEventListener('pointercancel', stopDragging);

    if (lastWidth <= SIDEBAR_COLLAPSE_SNAP_THRESHOLD) {
      setSetting('sidebarCollapsed', true);
      setIsVisuallyCollapsed(true);
      visuallyCollapsedRef.current = true;
      return;
    }
    if (sidebarCollapsed) setSetting('sidebarCollapsed', false);
    setSetting('sidebarWidth', lastWidth);
  }, [handlePointerMove, setSetting, sidebarCollapsed]);

  const handleResizePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isDraggingRef.current = true;
    setIsDragging(true);
    document.documentElement.classList.add('sidebar-animating');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    dragStateRef.current = { lastWidth: motionWidth.get(), rafId: null };
    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', stopDragging);
    document.addEventListener('pointercancel', stopDragging);
  }, [motionWidth, handlePointerMove, stopDragging]);

  // ─── Tab item renderer ────────────────────────────────────────────────────
  const renderTabItem = useCallback((tab: Tab) => {
    const isSel = selectedTabIds.includes(tab.id);
    return (
      <div ref={(node) => { tabRefs.current[tab.id] = node; }}>
        {isVisuallyCollapsed ? (
          <Tooltip content={tab.title || (tab.isInternal ? 'New Tab' : tab.url)} side="right" delay={300}>
            <div>
              <VerticalTabItem
                tab={tab}
                isActive={tab.id === activeTabId}
                isSelected={isSel}
                collapsed
                tabIndex={tab.id === activeTabId ? 0 : -1}
                onActivate={(e) => handleTabActivate(tab.id, e)}
                onClose={() => closeTab(tab.id)}
                onContextMenu={(e) => { e.preventDefault(); setContextMenu({ tabId: tab.id, x: e.clientX, y: e.clientY }); }}
              />
            </div>
          </Tooltip>
        ) : (
          <VerticalTabItem
            tab={tab}
            isActive={tab.id === activeTabId}
            isSelected={isSel}
            collapsed={false}
            tabIndex={tab.id === activeTabId ? 0 : -1}
            onActivate={(e) => handleTabActivate(tab.id, e)}
            onClose={() => closeTab(tab.id)}
            onContextMenu={(e) => { e.preventDefault(); setContextMenu({ tabId: tab.id, x: e.clientX, y: e.clientY }); }}
          />
        )}
      </div>
    );
  }, [isVisuallyCollapsed, activeTabId, selectedTabIds, handleTabActivate, closeTab]);

  // ─── Toggle collapse ──────────────────────────────────────────────────────
  const toggleCollapse = useCallback(() => {
    document.documentElement.classList.add('sidebar-animating');
    const next = !sidebarCollapsed;
    setSetting('sidebarCollapsed', next);
  }, [sidebarCollapsed, setSetting]);

  return (
    <>
      {isDragging && <div className="fixed inset-0 z-[9999] cursor-col-resize" />}

      <motion.aside
        className={cn(
          'flex flex-col h-full overflow-hidden bg-[#3b3b40] text-[#f1f1f3]',
          'shadow-[inset_-1px_0_0_rgba(255,255,255,0.08)]',
          'vertical-tab-sidebar z-40 flex-none sidebar',
        )}
        style={{
          width: motionWidth,
          willChange: 'width',
        }}
      >
        {/* ─── Inner panel ─── */}
        <div
          className="flex flex-col h-full"
          style={{
            width: '100%',
            minWidth: SIDEBAR_COLLAPSED_WIDTH,
          }}
        >
          {/* ─── Header row ─── */}
          <div className="relative flex-none drag" style={{ minHeight: 44 }}>
            <div
              className={cn(
                'absolute top-0 left-0 h-11 flex items-center no-drag z-10 pl-[7.5px]',
                isVisuallyCollapsed ? 'w-[52px] justify-center pl-0' : 'pl-2',
              )}
            >
              <Tooltip
                content={isVisuallyCollapsed ? 'Expand tabs' : 'Minimize tabs'}
                side="right"
                delay={300}
              >
                <button
                  onClick={toggleCollapse}
                  className={cn(
                    'h-9 w-9 rounded-md inline-flex items-center justify-center transition-colors',
                    'text-[#d7d7dc] hover:bg-white/[0.10] hover:text-white',
                    isVisuallyCollapsed && 'bg-white/[0.08] ring-1 ring-white/[0.08]',
                  )}
                  aria-label={isVisuallyCollapsed ? 'Expand tabs' : 'Minimize tabs'}
                  aria-pressed={!isVisuallyCollapsed}
                >
                  {isVisuallyCollapsed ? <PanelLeft size={20} strokeWidth={1.8} /> : <PanelLeftClose size={20} strokeWidth={1.8} />}
                </button>
              </Tooltip>
            </div>
          </div>

          {/* ─── Scroll shadow top ─── */}
          {scrollShadow.top && (
            <div className="absolute left-0 right-0 h-3 bg-gradient-to-b from-[#3b3b40] to-transparent z-10 pointer-events-none" style={{ top: 44 }} />
          )}

          {/* ─── Tab list ─── */}
          <div className="relative flex-1 min-h-0">
            <div
              ref={listRef}
              role="tablist"
              aria-orientation="vertical"
              aria-label="Tabs"
              onKeyDown={handleKeyDown}
              className={cn(
                "h-full overflow-x-hidden scrollbar-thin px-1.5 py-0 no-drag",
                verticalTabScrollBehavior === 'shrink' ? "overflow-y-hidden" : "overflow-y-auto",
                verticalTabScrollBehavior === 'shrink' && "vertical-tabs-shrink"
              )}
            >
              {filteredPinned.length > 0 && (
                <div className="mb-1">
                  <div className={cn('space-y-0.5', isVisuallyCollapsed ? 'flex flex-col items-center' : '')}>
                    {filteredPinned.map((tab) => (
                      <div key={tab.id}>{renderTabItem(tab)}</div>
                    ))}
                  </div>
                  <div className="h-3" />
                </div>
              )}

              <Reorder.Group
                axis="y"
                values={visibleUnpinnedTabs}
                onReorder={(newOrder: Tab[]) => {
                  if (searchQuery) return;
                  for (let i = 0; i < newOrder.length; i++) {
                    if (newOrder[i].id !== visibleUnpinnedTabs[i]?.id) {
                      const fromIdx = tabs.findIndex((t) => t.id === newOrder[i].id);
                      const target = visibleUnpinnedTabs[i];
                      const toIdx = target ? tabs.findIndex((t) => t.id === target.id) : -1;
                      if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) reorderTabs(fromIdx, toIdx);
                      break;
                    }
                  }
                }}
                className="space-y-0.5"
                as="div"
              >
                <AnimatePresence initial={false}>
                  {visibleUnpinnedItems.map((item) => {
                    if (item.type === 'group') {
                      const activeInGroup = tabs.some((tab) => tab.groupId === item.group.id && tab.id === activeTabId);
                      return (
                        <motion.div
                          key={`group-${item.group.id}`}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: isVisuallyCollapsed ? 0 : 'auto', opacity: isVisuallyCollapsed ? 0 : 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.12, ease: SNAPPY_EASE }}
                          style={{ transformOrigin: 'top' }}
                          className="overflow-hidden py-0.5"
                        >
                          <TabGroupChip group={item.group} active={activeInGroup} vertical />
                        </motion.div>
                      );
                    }

                    const tab = item.tab;
                    return (
                      <Reorder.Item
                        key={tab.id}
                        value={tab}
                        as="div"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.12, ease: SNAPPY_EASE }}
                        whileDrag={{ zIndex: 50, scale: 1.02, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}
                        dragListener={!searchQuery && !isVisuallyCollapsed}
                        className="overflow-hidden"
                      >
                        {renderTabItem(tab)}
                      </Reorder.Item>
                    );
                  })}
                </AnimatePresence>
              </Reorder.Group>
            </div>
          </div>

          {/* ─── Footer: "+ New Tab" (persistent at bottom — Brave-style) ─── */}
          <div className="flex-none px-2 pb-1.5 pt-1 no-drag">
            <button
              onClick={addNewTab}
              className={cn(
                "group w-full h-10 rounded-md flex items-center transition-colors",
                isVisuallyCollapsed ? "justify-center text-[#d7d7dc] hover:bg-white/[0.08] hover:text-white" : "px-1 justify-between text-[#f1f1f3] hover:bg-white/[0.08]"
              )}
              aria-label="New tab"
            >
              <div className={cn(
                "flex items-center gap-3 min-w-0",
                isVisuallyCollapsed ? "w-9 h-8 justify-center rounded-full hover:bg-white/[0.10]" : ""
              )}>
                <Plus size={18} strokeWidth={2} className="flex-none" />
                {!isVisuallyCollapsed && <span className="text-[14px] font-medium truncate">New Tab</span>}
              </div>
              {!isVisuallyCollapsed && (
                <span className="flex items-center gap-1 flex-none opacity-80">
                  <kbd className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-white/[0.10] text-[#f1f1f3]">Ctrl</kbd>
                  <kbd className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-white/[0.10] text-[#f1f1f3]">T</kbd>
                </span>
              )}
            </button>
          </div>

          {/* ─── Scroll shadow bottom ─── */}
          {scrollShadow.bottom && (
            <div className="absolute bottom-0 left-0 right-0 h-3 bg-gradient-to-t from-[#3b3b40] to-transparent z-10 pointer-events-none" />
          )}

        </div>

        {/* ─── Resize handle ─── */}
        <div
          className="absolute top-0 right-0 w-[4px] h-full cursor-col-resize hover:bg-accent-500/30 active:bg-accent-500/50 transition-colors z-50 no-drag"
          onPointerDown={handleResizePointerDown}
        />
      </motion.aside>

      <TabContextMenu
        open={!!contextMenu}
        position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : { x: 0, y: 0 }}
        tabId={contextMenu?.tabId ?? null}
        onClose={() => setContextMenu(null)}
      />
    </>
  );
}

type VisibleTabItem = { type: 'group'; group: TabGroup } | { type: 'tab'; tab: Tab };

function buildVisibleItems(
  tabs: Tab[],
  groups: TabGroup[],
  activeTabId: string | null,
  forceExpanded: boolean,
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

    if (forceExpanded || !group.collapsed || tab.id === activeTabId) {
      items.push({ type: 'tab', tab });
    }
  }

  return items;
}
