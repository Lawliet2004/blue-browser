import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Search, Plus, X, History, Pencil, Sparkles, Mic, Camera,
  Bookmark as BookmarkIcon, VenetianMask, Palette
} from 'lucide-react';
import type { OmniboxSuggestion } from '@shared/tab-types';
import { useActiveTab } from '@/hooks/useActiveTab';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore, useSearchEngine } from '@/stores/settingsStore';
import { useHistoryStore } from '@/stores/historyStore';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { Favicon } from '@/components/shared/Favicon';
import { resolveInputClient } from '@/lib/resolveInput';
import { getDomain } from '@/lib/url';
import { cn } from '@/lib/cn';
import { NTPClock } from './NTPClock';
import { NTPBackground } from './NTPBackground';
import { SearchLogo } from './SearchLogo';
import { CustomizeChromePanel } from './CustomizeChromePanel';
import { AIResponsePanel } from './AIResponsePanel';
import { generateAIResponse } from '@/lib/aiService';
import { ShortcutModal } from './ShortcutModal';
import { VoiceSearchModal } from './VoiceSearchModal';
import { CameraSearchModal } from './CameraSearchModal';
import { GreetingWidget, RecentTabsWidget, BookmarksWidget, ReadingListWidget, NotesWidget } from './widgets';

function tryEvaluateMath(expr: string): string | null {
  let clean = expr.trim();
  if (clean.startsWith('=')) {
    clean = clean.slice(1).trim();
  }
  if (!/^[0-9+\-*/().\s%^]+$/.test(clean)) {
    return null;
  }
  if (!/[+\-*/%^]/.test(clean)) {
    return null;
  }

  // Safe recursive-descent math evaluator (no eval/new Function)
  const tokenList = tokenize(clean.replace(/\^/g, '**'));
  if (!tokenList) return null;
  const tokens: string[] = tokenList;
  let pos = 0;

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (pos < tokens.length) {
      if (tokens[pos] === '+') { pos++; left += parseMulDiv(); }
      else if (tokens[pos] === '-') { pos++; left -= parseMulDiv(); }
      else break;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parsePow();
    while (pos < tokens.length) {
      if (tokens[pos] === '*') { pos++; left *= parsePow(); }
      else if (tokens[pos] === '/') { pos++; const r = parsePow(); if (r === 0) throw new Error('div by zero'); left /= r; }
      else if (tokens[pos] === '%') { pos++; const r = parsePow(); if (r === 0) throw new Error('mod by zero'); left %= r; }
      else break;
    }
    return left;
  }

  function parsePow(): number {
    let left = parseUnary();
    if (pos < tokens.length && tokens[pos] === '**') { pos++; left = Math.pow(left, parsePow()); }
    return left;
  }

  function parseUnary(): number {
    if (pos < tokens.length && tokens[pos] === '-') { pos++; return -parseAtom(); }
    if (pos < tokens.length && tokens[pos] === '+') { pos++; return parseAtom(); }
    return parseAtom();
  }

  function parseAtom(): number {
    if (pos >= tokens.length) throw new Error('unexpected end');
    if (tokens[pos] === '(') {
      pos++;
      const val = parseAddSub();
      if (pos >= tokens.length || tokens[pos] !== ')') throw new Error('missing )');
      pos++;
      return val;
    }
    const tok = tokens[pos];
    if (/^-?\d+(\.\d+)?$/.test(tok)) { pos++; return parseFloat(tok); }
    throw new Error(`unexpected token: ${tok}`);
  }

  function tokenize(s: string): string[] | null {
    const result: string[] = [];
    const re = /\s*(\d+(?:\.\d+)?|\*\*|[+\-*/%()])\s*/g;
    let lastIdx = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s)) !== null) {
      if (m.index !== lastIdx && s.slice(lastIdx, m.index).trim()) return null;
      result.push(m[1]);
      lastIdx = re.lastIndex;
    }
    if (lastIdx !== s.length && s.slice(lastIdx).trim()) return null;
    return result;
  }

  try {
    const result = parseAddSub();
    if (pos !== tokens.length) return null;
    if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
      return String(result);
    }
  } catch {
    // silent ignore
  }
  return null;
}

interface CustomShortcut {
  id: string;
  title: string;
  url: string;
}

const DEFAULT_SHORTCUTS: CustomShortcut[] = [
  { id: 'leetcode', title: 'LeetCode', url: 'https://leetcode.com' },
  { id: 'chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com' },
  { id: 'claude', title: 'Claude', url: 'https://claude.ai' },
  { id: 'arena', title: 'LM Arena', url: 'https://lmarena.ai' },
  { id: 'gmail', title: 'Gmail', url: 'https://mail.google.com' },
  { id: 'youtube', title: 'YouTube', url: 'https://www.youtube.com' },
  { id: 'linkedin', title: 'LinkedIn', url: 'https://www.linkedin.com' },
  { id: 'testbook', title: 'Testbook', url: 'https://testbook.com' }
];

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

// Left sidebar removed to prevent layout overlap with VerticalTabStrip

export function NewTabPage() {
  const activeTab = useActiveTab();
  const settings = useSettingsStore((s) => s.settings);
  const searchEngine = useSearchEngine();
  const isIncognito = activeTab?.isPrivate || new URLSearchParams(window.location.search).get('incognito') === 'true';
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>(() => {
    return (localStorage.getItem('ntp-time-format') as '12h' | '24h') || '12h';
  });

  const showShortcuts = settings.ntpShowShortcuts;

  const [shortcuts, setShortcuts] = useState<CustomShortcut[]>(() => {
    const SHORTCUTS_VERSION = 'v4';
    const savedVersion = localStorage.getItem('ntp-shortcuts-version');
    const saved = localStorage.getItem('custom-ntp-shortcuts');

    if (savedVersion !== SHORTCUTS_VERSION) {
      localStorage.setItem('custom-ntp-shortcuts', JSON.stringify(DEFAULT_SHORTCUTS));
      localStorage.setItem('ntp-shortcuts-version', SHORTCUTS_VERSION);
      return DEFAULT_SHORTCUTS;
    }

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    return DEFAULT_SHORTCUTS;
  });

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<OmniboxSuggestion[]>([]);
  const [highlight, setHighlight] = useState(-1);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showAllShortcuts, setShowAllShortcuts] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [editingShortcutId, setEditingShortcutId] = useState<string | null>(null);

  // AI Mode State
  const [aiMode, setAiMode] = useState(false);
  const [isAIPanelOpen, setIsAIPanelOpen] = useState(false);
  const aiConfig = {
    provider: settings.aiProvider,
    apiKey: settings.aiApiKey,
    model: settings.aiModel,
  };

  // Reactive history subscriptions (replaces getState() calls)
  const recentHistory = useHistoryStore((s) => s.recent);
  const recentAiModeSearches = useMemo(
    () => recentHistory.filter((h) => h.url.includes('udm=50')).slice(0, 8),
    [recentHistory],
  );
  // Voice & Camera Search States
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [recentTabsOpen, setRecentTabsOpen] = useState(false);
  useEffect(() => {
    localStorage.setItem('custom-ntp-shortcuts', JSON.stringify(shortcuts));
  }, [shortcuts]);

  const handleSaveShortcut = (title: string, url: string) => {
    if (modalMode === 'add') {
      const newShortcut: CustomShortcut = {
        id: crypto.randomUUID(),
        title,
        url,
      };
      setShortcuts([...shortcuts, newShortcut]);
    } else if (modalMode === 'edit' && editingShortcutId) {
      setShortcuts(
        shortcuts.map((s) =>
          s.id === editingShortcutId
            ? { ...s, title, url }
            : s
        )
      );
    }
    setIsModalOpen(false);
    setEditingShortcutId(null);
  };

  const handleDeleteShortcut = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setShortcuts(shortcuts.filter((s) => s.id !== id));
  };

  const handleOpenEdit = (shortcut: CustomShortcut, e: React.MouseEvent) => {
    e.stopPropagation();
    setModalMode('edit');
    setEditingShortcutId(shortcut.id);
    setIsModalOpen(true);
  };

  const editingShortcut = shortcuts.find((s) => s.id === editingShortcutId);
  const initialTitle = editingShortcut ? editingShortcut.title : '';
  const initialUrl = editingShortcut ? editingShortcut.url : '';

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const navigate = (url: string) => {
    if (!activeTab) return;
    if (url.startsWith('copy:')) {
      const val = url.slice(5);
      navigator.clipboard.writeText(val);
      setQuery(val);
      setSuggestions([]);
      setHighlight(-1);
      return;
    }
    window.bridge.navigate({ windowId: activeTab.windowId, tabId: activeTab.id, url });
    useBrowserStore.getState().updateTab(activeTab.id, { url, isInternal: false, loading: true });
  };

  const mostVisitedShortcuts: CustomShortcut[] = useMemo(() => {
    const byDomain = new Map<string, CustomShortcut>();
    for (const item of recentHistory) {
      try {
        const url = new URL(item.url);
        if (!['http:', 'https:'].includes(url.protocol)) continue;
        const domain = url.hostname.replace(/^www\./, '');
        if (byDomain.has(domain)) continue;
        byDomain.set(domain, {
          id: `visited-${domain}`,
          title: item.title || domain,
          url: item.url,
        });
      } catch {
        // Ignore malformed/internal history rows.
      }
      if (byDomain.size >= 10) break;
    }
    return [...byDomain.values()];
  }, [recentHistory]);

  const activeShortcuts =
    settings.ntpShortcutMode === 'mostVisited' ? mostVisitedShortcuts : shortcuts;
  const canEditShortcuts = settings.ntpShortcutMode === 'custom';

  const onSearch = () => {
    if (!query.trim()) return;
    if (highlight >= 0 && suggestions[highlight]) {
      navigate(suggestions[highlight].url);
    } else {
      if (aiMode) {
        // Route through Google's AI Mode (no API key required) — udm=50.
        navigate(`https://www.google.com/search?udm=50&q=${encodeURIComponent(query)}`);
      } else {
        navigate(resolveInputClient(query, searchEngine));
      }
    }
  };

  const handleAIGenerate = async (queryText: string): Promise<string> => {
    return await generateAIResponse(queryText, aiConfig);
  };

  const onChange = (v: string) => {
    setQuery(v);
    requestIdRef.current += 1;
    const requestId = requestIdRef.current;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    // Quick Command Helper
    if (v === '/') {
      const commands: OmniboxSuggestion[] = [
        { type: 'navigate', title: 'Open Settings (/settings)', url: 'chrome://settings', favicon: null },
        { type: 'navigate', title: 'Open History (/history)', url: 'chrome://history', favicon: null },
        { type: 'navigate', title: 'Open Bookmarks (/bookmarks)', url: 'chrome://bookmarks', favicon: null },
        { type: 'navigate', title: 'Open Downloads (/downloads)', url: 'chrome://downloads', favicon: null },
        { type: 'navigate', title: 'Open Terminal (/terminal)', url: 'chrome://terminal', favicon: null },
        { type: 'navigate', title: 'Open Extensions (/extensions)', url: 'chrome://extensions', favicon: null },
        { type: 'navigate', title: 'Open Web Store (/webstore)', url: 'chrome://webstore', favicon: null }
      ];
      setSuggestions(commands);
      setHighlight(-1);
      return;
    }

    if (v.startsWith('/')) {
      const commands = [
        { cmd: '/settings', label: 'Open Settings', url: 'chrome://settings' },
        { cmd: '/history', label: 'Open History', url: 'chrome://history' },
        { cmd: '/bookmarks', label: 'Open Bookmarks', url: 'chrome://bookmarks' },
        { cmd: '/downloads', label: 'Open Downloads', url: 'chrome://downloads' },
        { cmd: '/terminal', label: 'Open Terminal', url: 'chrome://terminal' },
        { cmd: '/extensions', label: 'Open Extensions', url: 'chrome://extensions' },
        { cmd: '/webstore', label: 'Open Web Store', url: 'chrome://webstore' }
      ];
      const matched = commands
        .filter(c => c.cmd.startsWith(v.toLowerCase()))
        .map(c => ({
          type: 'navigate' as const,
          title: `${c.label} (${c.cmd})`,
          url: c.url,
          favicon: null
        }));
      setSuggestions(matched);
      setHighlight(-1);
      return;
    }

    if (!v.trim()) {
      setSuggestions([]);
      setHighlight(-1);
      return;
    }

    // Math Evaluation Helper
    const mathResult = tryEvaluateMath(v);

    // Bookmarks and History local search
    const normalizedQuery = v.toLowerCase().trim();
    const localBookmarks = useBookmarkStore.getState().bookmarks
      .filter(b => b.title.toLowerCase().includes(normalizedQuery) || b.url.toLowerCase().includes(normalizedQuery))
      .slice(0, 3)
      .map(b => ({
        type: 'bookmark' as const,
        title: b.title,
        url: b.url,
        favicon: b.favicon || null
      }));

    const localHistory = useHistoryStore.getState().recent
      .filter(h => (h.title?.toLowerCase().includes(normalizedQuery) || h.url.toLowerCase().includes(normalizedQuery)))
      .slice(0, 3)
      .map(h => ({
        type: 'history' as const,
        title: h.title || h.url,
        url: h.url,
        favicon: h.favicon || null
      }));

    debounceRef.current = setTimeout(async () => {
      const r = await window.bridge.omniboxSuggest(v);
      if (requestId !== requestIdRef.current) return;

      let combined: OmniboxSuggestion[] = [];

      // Add math calculator result if available
      if (mathResult !== null) {
        combined.push({
          type: 'search',
          title: `Calculator: = ${mathResult} (Click to copy)`,
          url: `copy:${mathResult}`,
          favicon: null
        });
      }

      // Add local matches
      combined = [...combined, ...localBookmarks, ...localHistory];

      // Add api results
      combined = [...combined, ...r];

      // Deduplicate suggestions by URL
      const urls = new Set<string>();
      const deduped = combined.filter(item => {
        const key = item.url.toLowerCase();
        if (urls.has(key)) return false;
        urls.add(key);
        return true;
      });

      setSuggestions(deduped.slice(0, 8));
      setHighlight(-1);
    }, 120);
  };

  const getSuggestionIcon = (type: string) => {
    if (type === 'bookmark') return <BookmarkIcon size={14} className="text-purple-500 flex-shrink-0" />;
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Good morning, Papan';
    if (hour >= 12 && hour < 17) return 'Good afternoon, Papan';
    return 'Good evening, Papan';
  };

  if (isIncognito) {
    return (
      <div className="relative h-full w-full bg-[#121214] text-neutral-200 flex flex-col items-center justify-center px-8 py-12 overflow-y-auto select-none">
        <div className="max-w-2xl w-full flex flex-col items-center text-center gap-6 z-10">
          <div className="h-16 w-16 rounded-full bg-neutral-900/50 backdrop-blur-xl border border-white/5 flex items-center justify-center text-purple-400 shadow-soft-xl">
            <VenetianMask size={36} className="text-purple-400" />
          </div>
          <h1 className="text-3xl font-light text-white">You’ve gone incognito</h1>
          <p className="text-sm text-neutral-400 max-w-lg leading-relaxed">
            Now you can browse privately, and other people who use this device won’t see your activity. However, downloads, bookmarks and reading list items will be saved.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left w-full mt-6 bg-black/20 backdrop-blur-md p-6 rounded-[24px] border border-white/10 shadow-soft-xl">
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Chrome Clone won’t save:</h3>
              <ul className="text-xs text-neutral-400 space-y-2 list-disc list-inside">
                <li>Your browsing history</li>
                <li>Cookies and site data</li>
                <li>Information entered in forms</li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Your activity might still be visible to:</h3>
              <ul className="text-xs text-neutral-400 space-y-2 list-disc list-inside">
                <li>Websites you visit</li>
                <li>Your employer or school</li>
                <li>Your Internet service provider</li>
              </ul>
            </div>
          </div>
          
          <div className="w-full max-w-lg mt-6 relative z-10">
            <div className="relative group">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (query.trim()) {
                      navigate(resolveInputClient(query, searchEngine));
                    }
                  }
                }}
                placeholder={`Search privately with ${searchEngine.name}`}
                className="w-full h-12 pl-12 pr-6 rounded-full bg-neutral-900/60 backdrop-blur-md text-sm outline-none text-white placeholder:text-neutral-500 border border-white/10 focus:border-purple-500/50 shadow-inner"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full flex flex-col items-center justify-center px-8 text-white select-none overflow-hidden bg-neutral-950/10">
      <NTPBackground variant={settings.ntpBackground} />

      {/* Main Centered Content */}
      <div 
        className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center text-center -mt-8"
      >
        {/* Header Greeting & Subtitle */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="mb-8"
        >
          <h1 className="text-[40px] md:text-[48px] font-extralight tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)] leading-tight mb-2">
            {getGreeting()}
          </h1>
          <p className="text-base md:text-[17px] text-white/55 font-light tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
            What do you want to build today?
          </p>
        </motion.div>

        {/* Glassmorphism Search Bar */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15, ease: 'easeOut' }}
          className="relative w-full max-w-[680px] z-30 mb-8"
        >
          <div className="relative group">
            <Search
              size={20}
              strokeWidth={1.75}
              className="absolute left-5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none"
            />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onSearch();
                }
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHighlight((h) => Math.min(suggestions.length - 1, h + 1));
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlight((h) => Math.max(-1, h - 1));
                }
              }}
              placeholder={aiMode ? 'Ask AI anything...' : `Search ${searchEngine.name} or type a URL`}
              className={cn(
                "w-full h-14 pl-14 pr-44 rounded-full bg-black/20 hover:bg-black/30 focus:bg-black/35 backdrop-blur-xl text-base outline-none text-white placeholder:text-white/40 transition duration-300 shadow-[0_4px_24px_rgba(0,0,0,0.25)] border border-white/10 hover:border-white/20 focus:border-white/25",
                aiMode ? "border-sky-500/40 ring-1 ring-sky-500/25" : ""
              )}
            />
            {/* Right side controls — mic, camera, AI Mode pill */}
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsVoiceOpen(true)}
                aria-label="Voice Search"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full
                  text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                title="Voice search"
              >
                <Mic size={16} strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => setIsCameraOpen(true)}
                aria-label="Search by image"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full
                  text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                title="Search by image"
              >
                <Camera size={16} strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const trimmed = query.trim();
                  if (trimmed) {
                    navigate(`https://www.google.com/search?udm=50&q=${encodeURIComponent(trimmed)}`);
                  } else {
                    setAiMode(!aiMode);
                  }
                }}
                aria-label="AI Mode"
                title={aiMode ? 'AI Mode is on — press Enter to search with AI' : 'Search with Google AI Mode'}
                className={cn(
                  "ml-1 h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold transition-all duration-300",
                  aiMode
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/20 hover:bg-sky-500/30"
                    : "bg-white/5 text-white/70 border border-transparent hover:bg-white/10"
                )}
              >
                <Sparkles size={12} strokeWidth={2} className="text-sky-400" />
                AI Mode
              </button>
            </div>
          </div>

          {/* Search Suggestions */}
          {suggestions.length > 0 && query.trim() && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="absolute top-full left-0 right-0 mt-3 z-[60] rounded-[24px] 
                bg-black/85 backdrop-blur-2xl border border-white/10 
                shadow-[0_8px_32px_rgba(0,0,0,0.5)] py-2 overflow-hidden"
            >
              {suggestions.map((s, i) => (
                <button
                  key={`${s.type}-${s.url}-${s.title}-${i}`}
                  onMouseEnter={() => setHighlight(i)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    navigate(s.url);
                  }}
                  className={cn(
                    'w-full px-5 py-3 flex items-center gap-4 text-[13px] text-left transition-colors',
                    i === highlight ? 'bg-white/10 text-white' : 'text-white/85 hover:bg-white/5',
                  )}
                >
                  <div className="flex-shrink-0 opacity-70 scale-100">{getSuggestionIcon(s.type)}</div>
                  <span className="flex-1 truncate font-medium">{s.title}</span>
                  <span className="text-[9px] text-white/40 font-bold uppercase tracking-wider">{s.type}</span>
                </button>
              ))}
            </motion.div>
          )}

          {/* AI Mode recent searches */}
          {aiMode && !query.trim() && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="absolute top-full left-0 right-0 mt-3 z-[55] rounded-[24px]
                bg-black/85 backdrop-blur-2xl border border-white/10
                shadow-[0_8px_32px_rgba(0,0,0,0.5)] py-2 overflow-hidden"
            >
              {recentAiModeSearches.length === 0 ? (
                <div className="px-5 py-3.5 text-xs text-white/50 text-center">
                  No AI Mode searches yet. Try asking something.
                </div>
              ) : recentAiModeSearches.map((h) => {
                  let q = h.title || h.url;
                  try {
                    const u = new URL(h.url);
                    const qParam = u.searchParams.get('q');
                    if (qParam) q = qParam;
                  } catch (err) {
                    console.error('Failed to parse AI search URL:', err);
                  }
                  return (
                    <button
                      key={h.id}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        navigate(h.url);
                      }}
                      className="w-full px-5 py-3 flex items-center gap-4 text-xs text-left
                        hover:bg-white/5 transition-colors group"
                    >
                      <History size={14} className="flex-shrink-0 text-white/40" />
                      <div className="flex-1 min-w-0">
                        <div className="truncate text-white/85">{q}</div>
                        <div className="text-[9px] text-white/40">AI Mode</div>
                      </div>
                    </button>
                  );
                })}
            </motion.div>
          )}
        </motion.div>

        {/* Clean Shortcut Grid */}
        {showShortcuts && !aiMode && !(suggestions.length > 0 && query.trim()) && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.25, ease: 'easeOut' }}
            className="w-full max-w-2xl grid grid-cols-4 gap-4 px-4"
          >
            {(showAllShortcuts ? activeShortcuts : activeShortcuts.slice(0, 8)).map((site, i) => (
              <motion.div
                key={site.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, delay: 0.03 * i, ease: 'easeOut' }}
                className="group relative flex flex-col items-center justify-center p-4 rounded-[24px] 
                  bg-black/15 backdrop-blur-md border border-white/5 
                  hover:border-white/15 hover:bg-black/30 hover:shadow-soft-xl 
                  hover:scale-[1.03] active:scale-[0.98] transition-all duration-300 cursor-pointer"
                onClick={() => navigate(site.url)}
              >
                {canEditShortcuts && (
                  <div className="absolute top-2.5 right-2.5 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-20">
                    <button
                      onClick={(e) => handleOpenEdit(site, e)}
                      className="h-5 w-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 transition-colors"
                      title="Edit shortcut"
                      aria-label="Edit shortcut"
                    >
                      <Pencil size={10} strokeWidth={2.25} />
                    </button>
                    <button
                      onClick={(e) => handleDeleteShortcut(site.id, e)}
                      className="h-5 w-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 transition-colors"
                      title="Remove shortcut"
                      aria-label="Remove shortcut"
                    >
                      <X size={10} strokeWidth={2.25} />
                    </button>
                  </div>
                )}

                {/* Glass tile for favicon */}
                <div className="h-12 w-12 rounded-2xl bg-white/5 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-300 shadow-inner">
                  <Favicon url={site.url} size={22} rounded />
                </div>

                {/* Label */}
                <div className="text-[12px] font-medium text-white/75 group-hover:text-white text-center truncate w-full px-1 transition-colors">
                  {site.title || getDomain(site.url)}
                </div>
              </motion.div>
            ))}

            {/* Add Shortcut tile */}
            {canEditShortcuts && shortcuts.length < 8 && (
              <motion.button
                key="add-shortcut"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, delay: 0.03 * shortcuts.length, ease: 'easeOut' }}
                onClick={() => {
                  setModalMode('add');
                  setIsModalOpen(true);
                }}
                className="group flex flex-col items-center justify-center p-4 rounded-[24px] 
                  bg-black/15 backdrop-blur-md border border-white/5 
                  hover:border-white/15 hover:bg-black/30 hover:shadow-soft-xl 
                  hover:scale-[1.03] active:scale-[0.98] transition-all duration-300"
              >
                <div className="h-12 w-12 rounded-2xl bg-white/5 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-300 shadow-inner">
                  <Plus size={20} className="text-white/60 group-hover:text-white transition-colors" strokeWidth={2} />
                </div>
                <div className="text-[12px] font-medium text-white/50 group-hover:text-white text-center truncate w-full px-1 transition-colors">
                  Add shortcut
                </div>
              </motion.button>
            )}
          </motion.div>
        )}

        {/* Collapsible Recent Tabs Trigger */}
        {!aiMode && !(suggestions.length > 0 && query.trim()) && (
          <div className="flex flex-col items-center w-full mt-4">
            <button
              onClick={() => setRecentTabsOpen(!recentTabsOpen)}
              className="px-5 py-2.5 rounded-full bg-black/15 hover:bg-black/25 backdrop-blur-md border border-white/5 hover:border-white/10 text-xs font-medium text-white/50 hover:text-white/90 flex items-center gap-2 shadow-soft-sm transition-all duration-300"
            >
              <History size={13} className={cn("transition-transform duration-300", recentTabsOpen && "rotate-180")} />
              {recentTabsOpen ? "Hide Recent Activity" : "Show Recent Activity"}
            </button>

            {/* Collapsible Recent Tabs Panel */}
            <motion.div
              initial={false}
              animate={{ height: recentTabsOpen ? 'auto' : 0, opacity: recentTabsOpen ? 1 : 0 }}
              transition={{ duration: 0.35, ease: 'easeInOut' }}
              className="overflow-hidden w-full max-w-lg"
            >
              <div className="mt-4 p-5 rounded-[24px] bg-black/30 backdrop-blur-xl border border-white/10 shadow-soft-2xl text-left">
                <h3 className="text-[10px] font-bold tracking-wider text-white/45 uppercase mb-3 px-1">
                  Recently Visited
                </h3>
                <div className="space-y-1.5 max-h-[200px] overflow-y-auto scrollbar-none pr-1">
                  {recentHistory.filter(h => !h.url.startsWith('chrome://')).slice(0, 5).map((item) => (
                    <button
                      key={item.id}
                      onClick={() => navigate(item.url)}
                      className="w-full flex items-center justify-between rounded-2xl px-4 py-2.5 text-left bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.03] hover:border-white/[0.08] transition-all duration-200 group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Favicon url={item.url} size={16} rounded />
                        <div className="truncate">
                          <p className="text-xs font-semibold text-white/85 truncate group-hover:text-white transition-colors">{item.title || getDomain(item.url)}</p>
                          <p className="text-[10px] text-white/40 truncate mt-0.5">{getDomain(item.url)}</p>
                        </div>
                      </div>
                      <span className="text-[10px] text-white/30 shrink-0 ml-4">
                        {relativeTime(item.visitTime)}
                      </span>
                    </button>
                  ))}
                  {recentHistory.filter(h => !h.url.startsWith('chrome://')).length === 0 && (
                    <p className="text-xs text-white/40 text-center py-6">No recent activity found.</p>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </div>

      {/* Customize Drawer */}
      <CustomizeChromePanel
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
      />

      {/* Shortcut Dialog Modal */}
      <ShortcutModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        mode={modalMode}
        initialTitle={initialTitle}
        initialUrl={initialUrl}
        onSave={handleSaveShortcut}
        shortcutsCount={shortcuts.length}
      />

      {/* Voice Search Modal Overlay */}
      <VoiceSearchModal
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        onTranscriptionComplete={(text) => {
          setQuery(text);
          const t = setTimeout(() => {
            setIsVoiceOpen(false);
            const resolvedUrl = aiMode
              ? `https://www.google.com/search?udm=50&q=${encodeURIComponent(text)}`
              : resolveInputClient(text, searchEngine);
            navigate(resolvedUrl);
          }, 600);
        }}
      />

      {/* Camera Search / Google Lens Modal Overlay */}
      <CameraSearchModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onSearchComplete={(redirectUrl) => {
          setIsCameraOpen(false);
          navigate(redirectUrl);
        }}
      />

      {/* AI Response Panel */}
      <AIResponsePanel
        isOpen={isAIPanelOpen}
        onClose={() => setIsAIPanelOpen(false)}
        query={query}
        onGenerate={handleAIGenerate}
      />

      {/* Customize Theme Button */}
      <div className="fixed bottom-6 right-6 z-40">
        <button
          onClick={() => setIsDrawerOpen(true)}
          className="h-10 px-4 rounded-full bg-black/20 hover:bg-black/30 backdrop-blur-md border border-white/10 hover:border-white/20 text-white/70 hover:text-white flex items-center gap-2 text-xs font-semibold shadow-soft-lg active:scale-95 transition-all duration-300"
          title="Customize Theme"
        >
          <Palette size={14} strokeWidth={2} className="text-white/60" />
          <span>Customize Theme</span>
        </button>
      </div>

    </div>
  );
}
