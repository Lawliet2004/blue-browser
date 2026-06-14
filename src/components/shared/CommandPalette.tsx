import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Eye, Sun, Moon, Settings, History, Download, RefreshCw, Search, Zap, Terminal,
  Puzzle, ShoppingCart, Globe, Bookmark, Sparkles, X, ArrowRight,
  type LucideIcon,
} from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useHistoryStore } from '@/stores/historyStore';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { generateAIResponse } from '@/lib/aiService';

type ResultItem = {
  id: string;
  type: 'tab' | 'command' | 'history' | 'bookmark' | 'ai';
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  shortcut?: string;
  action: () => void;
};

const ACCENT = 'text-accent-500';

export function CommandPalette() {
  const open = useBrowserStore((s) => s.commandPaletteOpen);
  const setOpen = useBrowserStore((s) => s.setCommandPaletteOpen);
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const settings = useSettingsStore((s) => s.settings);
  const setSetting = useSettingsStore((s) => s.set);
  const historyEntries = useHistoryStore((s) => s.recent);
  const bookmarks = useBookmarkStore((s) => s.bookmarks);

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const allResultsRef = useRef<ResultItem[]>([]);
  const selectedIdxRef = useRef(0);

  const isAiMode = query.startsWith('>');
  const aiQuery = isAiMode ? query.slice(1).trim() : '';

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setSelectedIdx(0);
    setAiResult(null);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
      useHistoryStore.getState().refresh();
      useBookmarkStore.getState().refresh();
    } else {
      setQuery('');
      setSelectedIdx(0);
      setAiResult(null);
    }
  }, [open]);

  const navigate = (url: string) => {
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (activeTab) {
      window.bridge.navigate({ tabId: activeTab.id, windowId: window.bridge.windowId, url });
    } else {
      window.bridge.requestNewTab(url);
    }
    close();
  };

  const openNewTab = (url?: string) => {
    window.bridge.requestNewTab(url);
    close();
  };

  const builtinCommands: ResultItem[] = [
    {
      id: 'new-tab', type: 'command', label: 'New Tab', shortcut: 'Ctrl+T',
      icon: <Plus size={14} className={ACCENT} />,
      action: () => openNewTab('chrome://newtab'),
    },
    {
      id: 'incognito', type: 'command', label: 'New Incognito Window', shortcut: 'Ctrl+Shift+N',
      icon: <Eye size={14} className={ACCENT} />,
      action: () => { window.bridge.newIncognitoWindow(); close(); },
    },
    {
      id: 'toggle-theme', type: 'command',
      label: settings.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      icon: settings.theme === 'dark' ? <Sun size={14} className={ACCENT} /> : <Moon size={14} className={ACCENT} />,
      action: () => { setSetting('theme', settings.theme === 'dark' ? 'light' : 'dark'); close(); },
    },
    {
      id: 'settings', type: 'command', label: 'Open Settings', shortcut: 'Ctrl+,',
      icon: <Settings size={14} className={ACCENT} />,
      action: () => navigate('chrome://settings'),
    },
    {
      id: 'history', type: 'command', label: 'Open History', shortcut: 'Ctrl+H',
      icon: <History size={14} className={ACCENT} />,
      action: () => navigate('chrome://history'),
    },
    {
      id: 'downloads', type: 'command', label: 'Open Downloads', shortcut: 'Ctrl+J',
      icon: <Download size={14} className={ACCENT} />,
      action: () => navigate('chrome://downloads'),
    },
    {
      id: 'restore-tab', type: 'command', label: 'Restore Closed Tab', shortcut: 'Ctrl+Shift+T',
      icon: <RefreshCw size={14} className={ACCENT} />,
      action: async () => { await window.bridge.restoreClosedTab(); close(); },
    },
    {
      id: 'find', type: 'command', label: 'Find in Page', shortcut: 'Ctrl+F',
      icon: <Search size={14} className={ACCENT} />,
      action: () => { useBrowserStore.getState().setFindBarOpen(true); close(); },
    },
    {
      id: 'privacy', type: 'command', label: 'Privacy Dashboard',
      icon: <Zap size={14} className={ACCENT} />,
      action: () => navigate('chrome://privacy'),
    },
    {
      id: 'extensions', type: 'command', label: 'Extensions',
      icon: <Puzzle size={14} className={ACCENT} />,
      action: () => navigate('chrome://extensions'),
    },
    {
      id: 'webstore', type: 'command', label: 'Chrome Web Store',
      icon: <ShoppingCart size={14} className={ACCENT} />,
      action: () => navigate('chrome://webstore'),
    },
    {
      id: 'terminal', type: 'command', label: 'Open Terminal',
      icon: <Terminal size={14} className={ACCENT} />,
      action: () => navigate('chrome://terminal'),
    },
  ];

  const q = query.toLowerCase().trim();

  const matchingTabs: ResultItem[] = !isAiMode ? tabs
    .filter((t) => !q || t.title?.toLowerCase().includes(q) || t.url?.toLowerCase().includes(q))
    .slice(0, 4)
    .map((t) => ({
      id: `tab-${t.id}`,
      type: 'tab',
      label: t.title || t.url,
      sublabel: t.url,
      icon: t.favicon ? <img src={t.favicon} className="w-3.5 h-3.5 rounded-sm" onError={(e) => (e.currentTarget.style.display='none')} /> : <Globe size={14} className="text-text-secondary" />,
      action: () => { window.bridge.switchTab(t.id); close(); },
    })) : [];

  const matchingCommands: ResultItem[] = !isAiMode ? builtinCommands.filter(
    (c) => !q || c.label.toLowerCase().includes(q)
  ) : [];

  const matchingHistory: ResultItem[] = !isAiMode ? historyEntries
    .filter((h) => q && (h.title?.toLowerCase().includes(q) || h.url?.toLowerCase().includes(q)))
    .slice(0, 4)
    .map((h) => ({
      id: `hist-${h.id}`,
      type: 'history',
      label: h.title || h.url,
      sublabel: h.url,
      icon: h.favicon ? <img src={h.favicon} className="w-3.5 h-3.5 rounded-sm" onError={(e) => (e.currentTarget.style.display='none')} /> : <History size={14} className="text-text-secondary" />,
      action: () => navigate(h.url),
    })) : [];

  const matchingBookmarks: ResultItem[] = !isAiMode ? bookmarks
    .filter((b) => q && (b.title?.toLowerCase().includes(q) || b.url?.toLowerCase().includes(q)))
    .slice(0, 3)
    .map((b) => ({
      id: `bm-${b.url}`,
      type: 'bookmark',
      label: b.title || b.url,
      sublabel: b.url,
      icon: b.favicon ? <img src={b.favicon} className="w-3.5 h-3.5 rounded-sm" onError={(e) => (e.currentTarget.style.display='none')} /> : <Bookmark size={14} className="text-text-secondary" />,
      action: () => navigate(b.url),
    })) : [];

  const aiItem: ResultItem | null = isAiMode && aiQuery ? {
    id: 'ai-cmd',
    type: 'ai',
    label: aiLoading ? 'Thinking...' : aiQuery ? `Ask AI: "${aiQuery}"` : 'Type a question after >',
    icon: <Sparkles size={14} className="text-purple-400" />,
    action: async () => {
      if (!aiQuery || !settings.aiApiKey || aiLoading) return;
      setAiLoading(true);
      try {
        const response = await generateAIResponse(aiQuery, {
          provider: settings.aiProvider,
          apiKey: settings.aiApiKey,
          model: settings.aiModel,
        });
        setAiResult(response);
      } catch (err) {
        setAiResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setAiLoading(false);
      }
    },
  } : null;

  const allResults: ResultItem[] = [
    ...(aiItem ? [aiItem] : []),
    ...matchingTabs,
    ...matchingCommands,
    ...matchingHistory,
    ...matchingBookmarks,
  ];
  allResultsRef.current = allResults;

  useEffect(() => {
    setSelectedIdx(0);
    setAiResult(null);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    selectedIdxRef.current = selectedIdx;
  }, [selectedIdx]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(i + 1, allResultsRef.current.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        allResultsRef.current[selectedIdxRef.current]?.action();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selectedIdx}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIdx]);

  const sections: Array<{ title: string; items: ResultItem[] }> = [
    ...(aiItem ? [{ title: 'AI Assistant', items: [aiItem] }] : []),
    ...(matchingTabs.length > 0 ? [{ title: 'Open Tabs', items: matchingTabs }] : []),
    ...(matchingCommands.length > 0 ? [{ title: 'Commands', items: matchingCommands }] : []),
    ...(matchingHistory.length > 0 ? [{ title: 'Recent History', items: matchingHistory }] : []),
    ...(matchingBookmarks.length > 0 ? [{ title: 'Bookmarks', items: matchingBookmarks }] : []),
  ];

  let globalIdx = 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[9999] flex items-start justify-center pt-[15vh] px-4"
          style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.15, ease: [0.32, 0.72, 0, 1] }}
            className="w-full max-w-[640px] rounded-2xl overflow-hidden shadow-soft-xl border border-border-subtle"
            style={{ background: 'var(--color-surface-elevated, #1e1e2e)', maxHeight: '70vh', display: 'flex', flexDirection: 'column' }}
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border-subtle flex-none">
              <Search size={16} className="text-text-secondary flex-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tabs, commands, history… (type > for AI)"
                className="flex-1 bg-transparent border-none text-sm text-text-primary placeholder:text-text-secondary/60 focus:outline-none"
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button onClick={() => setQuery('')} className="p-1 rounded hover:bg-surface-hover text-text-secondary transition-colors flex-none">
                  <X size={13} />
                </button>
              )}
              <kbd className="flex-none px-1.5 py-0.5 text-[10px] font-mono text-text-muted bg-black/10 dark:bg-white/10 rounded border border-border-subtle">Esc</kbd>
            </div>

            <div ref={listRef} className="flex-1 overflow-y-auto py-1.5">
              {aiResult && (
                <div className="mx-3 mb-2 p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs text-text-primary leading-relaxed whitespace-pre-wrap select-text">
                  <div className="flex items-center gap-1.5 mb-2 text-purple-400 font-semibold text-[10px] uppercase tracking-wider">
                    <Sparkles size={11} />
                    <span>AI Response</span>
                  </div>
                  {aiResult}
                </div>
              )}

              {sections.length === 0 && (
                <div className="text-center py-10 text-sm text-text-secondary">
                  {q ? 'No results found' : 'Start typing to search…'}
                </div>
              )}

              {sections.map((section) => (
                <div key={section.title}>
                  <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-text-muted">
                    {section.title}
                  </div>
                  {section.items.map((item) => {
                    const idx = globalIdx++;
                    const isSelected = idx === selectedIdx;
                    return (
                      <button
                        key={item.id}
                        data-idx={idx}
                        onClick={item.action}
                        onMouseEnter={() => setSelectedIdx(idx)}
                        className={`w-full flex items-center gap-3 px-4 py-2 text-left text-sm transition-colors ${
                          isSelected
                            ? 'bg-accent-500/10 text-accent-500'
                            : 'text-text-primary hover:bg-surface-hover'
                        }`}
                      >
                        <span className="flex-none">{item.icon}</span>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{item.label}</div>
                          {item.sublabel && (
                            <div className="text-[10px] text-text-secondary truncate mt-0.5">{item.sublabel}</div>
                          )}
                        </div>
                        {item.shortcut && (
                          <kbd className="flex-none text-[10px] font-mono text-text-muted bg-black/10 dark:bg-white/10 px-1.5 py-0.5 rounded border border-border-subtle">
                            {item.shortcut}
                          </kbd>
                        )}
                        {item.type === 'ai' && (
                          <ArrowRight size={12} className="flex-none text-purple-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-4 px-4 py-2 border-t border-border-subtle flex-none text-[10px] text-text-muted">
              <span className="flex items-center gap-1"><kbd className="font-mono bg-black/10 dark:bg-white/10 px-1 rounded border border-border-subtle">↑↓</kbd> Navigate</span>
              <span className="flex items-center gap-1"><kbd className="font-mono bg-black/10 dark:bg-white/10 px-1 rounded border border-border-subtle">↵</kbd> Select</span>
              <span className="flex items-center gap-1"><kbd className="font-mono bg-black/10 dark:bg-white/10 px-1 rounded border border-border-subtle">Esc</kbd> Close</span>
              <span className="ml-auto flex items-center gap-1"><kbd className="font-mono bg-black/10 dark:bg-white/10 px-1 rounded border border-border-subtle">&gt;</kbd> AI mode</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
