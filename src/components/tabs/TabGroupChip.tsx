import { ChevronDown, ChevronRight, Palette, Pencil, Ungroup, X, Plus } from 'lucide-react';
import type { TabGroup } from '@shared/tab-types';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import { TAB_GROUP_COLORS } from '@/lib/constants/layout';

interface TabGroupChipProps {
  group: TabGroup;
  active?: boolean;
  vertical?: boolean;
}

export function TabGroupChip({ group, active, vertical }: TabGroupChipProps) {
  const updateTabGroup = useBrowserStore((s) => s.updateTabGroup);
  const removeTabGroup = useBrowserStore((s) => s.removeTabGroup);
  const closeTabGroup = useBrowserStore((s) => s.closeTabGroup);
  const setActiveTab = useBrowserStore((s) => s.setActiveTab);
  
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [editValue, setEditValue] = useState(group.title);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const groupTabCount = useBrowserStore((s) => s.tabs.reduce((acc, t) => t.groupId === group.id ? acc + 1 : acc, 0));

  const focusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (menu) {
      setEditValue(group.title);
      focusTimeoutRef.current = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 50);
    }
    return () => {
      if (focusTimeoutRef.current) clearTimeout(focusTimeoutRef.current);
    };
  }, [menu, group.title]);

  useEffect(() => {
    if (!menu) return;
    const onClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        handleRename();
        setMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
      if (e.key === 'Enter') {
        handleRename();
        setMenu(null);
      }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu, editValue]);

  const activateFirstTab = () => {
    const first = useBrowserStore.getState().tabs.find((t) => t.groupId === group.id);
    if (!first) return;
    setActiveTab(first.id);
    window.bridge.switchTab(first.id);
  };

  const toggleCollapsed = () => {
    updateTabGroup(group.id, { collapsed: !group.collapsed });
    if (group.collapsed) activateFirstTab();
  };

  const handleRename = () => {
    const title = editValue.trim() || 'Group';
    if (title === group.title) return;
    updateTabGroup(group.id, { title });
  };

  const setColor = (color: string) => {
    updateTabGroup(group.id, { color });
  };

  const closeGroup = async () => {
    const confirmClose = useSettingsStore.getState().settings.confirmCloseMultipleTabs;
    if (confirmClose && groupTabCount > 1) {
      if (!confirm(`Close group "${group.title}"? This will close ${groupTabCount} tabs.`)) {
        return;
      }
    }
    const ids = await closeTabGroup(group.id);
    for (const id of ids) {
      window.bridge.closeTab(id);
    }
    const next = useBrowserStore.getState().activeTabId;
    if (next) window.bridge.switchTab(next);
  };

  const newTabInGroup = async () => {
    setMenu(null);
    const r = await window.bridge.createTab({ url: 'chrome://newtab', windowId: window.bridge.windowId });
    useBrowserStore.getState().addTab({
      id: r.tabId, windowId: window.bridge.windowId, url: 'chrome://newtab', title: 'New Tab', favicon: null,
      loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: true,
      groupId: group.id
    });
    useBrowserStore.getState().setActiveTab(r.tabId);
  };

  return (
    <>
      <button
        type="button"
        onClick={toggleCollapsed}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu({ x: e.clientX, y: e.clientY });
        }}
        className={cn(
          'group no-drag inline-flex items-center gap-1.5 px-2.5 text-[11px] font-bold transition-colors duration-200',
          vertical ? 'h-8 w-full justify-start rounded-md' : 'h-7 mx-1 shrink-0 rounded-lg',
          active ? 'shadow-soft-sm' : 'hover:brightness-95 dark:hover:brightness-110',
          menu && 'ring-2 ring-accent-500 ring-offset-2 dark:ring-offset-surface'
        )}
        style={{
          color: group.color,
          backgroundColor: `${group.color}15`,
          borderLeft: `3px solid ${group.color}`,
        }}
        title={`${group.title} (${groupTabCount} tab${groupTabCount === 1 ? '' : 's'})`}
      >
        {group.collapsed ? <ChevronRight size={12} strokeWidth={3} /> : <ChevronDown size={12} strokeWidth={3} />}
        <span className={cn('truncate', vertical ? 'min-w-0' : 'max-w-32')}>
          {group.title}
        </span>
        <span className="ml-0.5 text-[10px] font-medium opacity-60 tabular-nums">{groupTabCount}</span>
      </button>

      <AnimatePresence>
        {menu && (
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.1, ease: 'easeOut' }}
            className="fixed z-[100] p-3 rounded-xl bg-surface-elevated border border-border-subtle shadow-soft-xl flex flex-col gap-3"
            style={{
              top: Math.min(menu.y + 12, window.innerHeight - 250),
              left: Math.min(menu.x, window.innerWidth - 220),
              width: 220,
            }}
          >
            <input
              ref={inputRef}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              placeholder="Name this group"
              className="w-full bg-black/[0.04] dark:bg-white/[0.04] border border-border-subtle rounded-md px-3 py-1.5 text-sm text-text-primary focus:outline-none focus:border-accent-500"
            />
            
            <div className="flex flex-wrap gap-2 px-1">
              {TAB_GROUP_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 border border-black/10 dark:border-white/10"
                  style={{ backgroundColor: c }}
                >
                  {group.color.toLowerCase() === c.toLowerCase() && (
                    <div className="w-2 h-2 rounded-full bg-white/90" />
                  )}
                </button>
              ))}
            </div>
            
            <div className="h-px bg-border-subtle -mx-3" />
            
            <div className="flex flex-col">
              <button onClick={newTabInGroup} className="flex items-center gap-2 w-full text-left px-2 py-1.5 text-xs text-text-primary hover:bg-black/[0.04] dark:hover:bg-white/[0.04] rounded transition-colors">
                <Plus size={14} className="text-text-muted" /> New tab in group
              </button>
              <button onClick={() => { removeTabGroup(group.id); setMenu(null); }} className="flex items-center gap-2 w-full text-left px-2 py-1.5 text-xs text-text-primary hover:bg-black/[0.04] dark:hover:bg-white/[0.04] rounded transition-colors">
                <Ungroup size={14} className="text-text-muted" /> Ungroup
              </button>
              <button onClick={() => { closeGroup(); setMenu(null); }} className="flex items-center gap-2 w-full text-left px-2 py-1.5 text-xs text-text-primary hover:bg-black/[0.04] dark:hover:bg-white/[0.04] rounded transition-colors">
                <X size={14} className="text-text-muted" /> Close group
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
