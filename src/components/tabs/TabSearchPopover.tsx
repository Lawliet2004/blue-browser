import { useEffect, useRef, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Globe, VenetianMask } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import type { Tab, TabGroup } from '@shared/tab-types';
import { Favicon } from '@/components/shared/Favicon';
import { cn } from '@/lib/cn';

interface TabSearchPopoverProps {
  open: boolean;
  onClose: () => void;
}

export function TabSearchPopover({ open, onClose }: TabSearchPopoverProps) {
  const [query, setQuery] = useState('');
  const [allTabs, setAllTabs] = useState<Tab[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const tabGroups = useBrowserStore((s) => s.tabGroups);
  const groupMap = useMemo(() => {
    const m = new Map<string, TabGroup>();
    for (const g of tabGroups) m.set(g.id, g);
    return m;
  }, [tabGroups]);

  useEffect(() => {
    if (open) {
      window.bridge.getAllTabs().then(setAllTabs).catch((err) => console.error('Failed to load tabs:', err));
      setQuery('');
      setSelectedIndex(0);
      const focusTimer = setTimeout(() => inputRef.current?.focus(), 10);
      return () => clearTimeout(focusTimer);
    }
  }, [open]);

  const filteredTabs = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return allTabs;
    return allTabs.filter(
      (t) => t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q)
    );
  }, [allTabs, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredTabs]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (i + 1) % Math.max(1, filteredTabs.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (i - 1 + filteredTabs.length) % Math.max(1, filteredTabs.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const tab = filteredTabs[selectedIndex];
      if (tab) {
        handleSelect(tab);
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  const handleSelect = (tab: Tab) => {
    // If it's the same window, just switch. 
    // If it's a different window, we need to focus that window.
    // window.bridge.switchTab already handles activation in the main process.
    window.bridge.switchTab(tab.id);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[10000] flex items-start justify-center pt-24 bg-black/20 backdrop-blur-[2px]">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
            className="w-full max-w-xl bg-surface-elevated glass shadow-soft-xl rounded-2xl overflow-hidden border border-border-subtle/60"
          >
            <div className="relative border-b border-border-subtle/60">
              <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search tabs..."
                className="w-full h-12 pl-11 pr-4 bg-transparent text-sm outline-none text-text-primary placeholder:text-text-muted"
              />
            </div>

            <div className="max-h-[400px] overflow-y-auto py-2">
              {filteredTabs.length === 0 ? (
                <div className="px-4 py-8 text-center text-text-muted text-sm">
                  No matching tabs open
                </div>
              ) : (
                filteredTabs.map((tab, idx) => {
                  const group = tab.groupId ? groupMap.get(tab.groupId) : undefined;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => handleSelect(tab)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={cn(
                        'w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors duration-75',
                        idx === selectedIndex ? 'bg-accent-500/10' : 'hover:bg-surface-hover'
                      )}
                    >
                      <div className="flex-none">
                        <Favicon url={tab.url} src={tab.favicon} size={16} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-text-primary truncate">
                            {tab.title || 'New Tab'}
                          </span>
                          {group && (
                            <span
                              className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full truncate max-w-20"
                              style={{
                                color: group.color,
                                backgroundColor: `${group.color}18`,
                              }}
                            >
                              {group.title}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-text-muted truncate">
                          {tab.url}
                        </div>
                      </div>
                      {tab.isPrivate && (
                        <VenetianMask size={14} className="flex-none text-text-muted" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
            
            <div className="px-4 py-2 bg-black/[0.02] dark:bg-white/[0.02] border-t border-border-subtle/40 flex items-center justify-between text-[10px] text-text-muted">
              <span>{filteredTabs.length} tabs open</span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <kbd className="px-1 rounded bg-surface border border-border-subtle shadow-sm font-sans">↑↓</kbd> to navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 rounded bg-surface border border-border-subtle shadow-sm font-sans">Enter</kbd> to switch
                </span>
              </div>
            </div>
          </motion.div>
          <div className="absolute inset-0 -z-10" onClick={onClose} />
        </div>
      )}
    </AnimatePresence>
  );
}
