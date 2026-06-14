import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronUp, ChevronDown, X, CaseSensitive } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { useActiveTab } from '@/hooks/useActiveTab';
import { IconButton } from '@/components/shared/IconButton';
import { cn } from '@/lib/cn';

interface FindBarProps {
  shellHeight: number;
}

export function FindBar({ shellHeight }: FindBarProps) {
  const activeTab = useActiveTab();
  const setFindBarOpen = useBrowserStore((s) => s.setFindBarOpen);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [matchInfo, setMatchInfo] = useState<{ active: number; total: number }>({ active: 0, total: 0 });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Offset the view so find results aren't hidden by the bar if possible
    window.bridge.setOverlayState({ topOffset: 60 });
    return () => {
      window.bridge.setOverlayState({ topOffset: 0 });
    };
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const off = window.bridge.onFoundInPage((e) => {
      if (e.tabId === activeTab?.id) {
        setMatchInfo({ active: e.activeMatchOrdinal, total: e.matches });
      }
    });
    return () => off();
  }, [activeTab?.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const search = (q: string, findNext: boolean, forward: boolean, caseSensitive: boolean = matchCase) => {
    if (!activeTab) return;
    if (!q.trim()) {
      setMatchInfo({ active: 0, total: 0 });
      window.bridge.stopFindInPage(activeTab.id);
      return;
    }
    window.bridge.findInPage({ 
      tabId: activeTab.id, 
      query: q, 
      forward, 
      findNext, 
      windowId: window.bridge.windowId,
      matchCase: caseSensitive 
    });
  };

  const onChange = (v: string) => {
    setQuery(v);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(v, false, true), 80);
  };

  const toggleMatchCase = () => {
    const newVal = !matchCase;
    setMatchCase(newVal);
    search(query, false, true, newVal);
  };

  const close = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (activeTab) {
      window.bridge.stopFindInPage(activeTab.id);
      // Re-focus the tab's webview
      window.bridge.switchTab(activeTab.id);
    }
    setFindBarOpen(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.98 }}
      transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
      className="fixed right-6 z-[60] flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-surface-elevated border border-border-subtle shadow-soft-2xl ring-1 ring-black/5 dark:ring-white/5"
      style={{ minWidth: 360, top: shellHeight + 12 }}
    >
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              search(query, true, !e.shiftKey);
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
          placeholder="Find in page"
          className="flex-1 bg-transparent border-0 outline-none text-[13px] text-text-primary placeholder:text-text-muted h-8"
        />
        <div className="flex items-center gap-2 pr-2 border-r border-border-subtle/40">
          <span className={cn(
            "text-[10px] font-bold tabular-nums whitespace-nowrap px-1.5 py-0.5 rounded-md",
            matchInfo.total > 0 ? "bg-accent-500/10 text-accent-600 dark:text-accent-400" : "text-text-muted"
          )}>
            {matchInfo.total > 0 ? `${matchInfo.active} / ${matchInfo.total}` : (query.trim() ? 'No results' : '')}
          </span>
          <button
            onClick={toggleMatchCase}
            title="Match case"
            className={cn(
              "p-1 rounded-md transition",
              matchCase 
                ? "bg-accent-500 text-white shadow-soft-sm" 
                : "text-text-muted hover:bg-black/5 dark:hover:bg-white/5"
            )}
          >
            <CaseSensitive size={14} strokeWidth={2.5} />
          </button>
        </div>
      </div>
      
      <div className="flex items-center gap-0.5">
        <IconButton size="sm" onClick={() => search(query, true, false)} aria-label="Previous">
          <ChevronUp size={16} />
        </IconButton>
        <IconButton size="sm" onClick={() => search(query, true, true)} aria-label="Next">
          <ChevronDown size={16} />
        </IconButton>
        <div className="w-[1px] h-4 bg-border-subtle/40 mx-1" />
        <IconButton size="sm" onClick={close} aria-label="Close find" className="hover:bg-red-500/10 hover:text-red-500">
          <X size={16} />
        </IconButton>
      </div>
    </motion.div>
  );
}
