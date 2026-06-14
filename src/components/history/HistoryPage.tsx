import { useEffect, useMemo, useRef, useState } from 'react';
import {
  History as HistoryIcon,
  Search,
  Trash2,
  X,
  Download,
  Upload,
  CheckSquare,
  Square,
  Calendar,
  Filter,
} from 'lucide-react';
import { useHistoryStore } from '@/stores/historyStore';
import { useBrowserStore } from '@/stores/browserStore';
import { Favicon } from '@/components/shared/Favicon';
import { stripProtocolForDisplay } from '@/lib/url';
import { cn } from '@/lib/cn';
import { ClearDataModal } from './ClearDataModal';
import type { HistoryEntry } from '@shared/tab-types';

function groupByDate(entries: HistoryEntry[]): Array<{ label: string; items: HistoryEntry[] }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const groups: Record<string, HistoryEntry[]> = {};
  const order: string[] = [];

  for (const e of entries) {
    const d = new Date(e.visitTime);
    let label: string;
    if (d >= today) label = 'Today';
    else if (d >= yesterday) label = 'Yesterday';
    else label = d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    if (!groups[label]) {
      groups[label] = [];
      order.push(label);
    }
    groups[label].push(e);
  }
  return order.map((label) => ({
    label,
    items: groups[label].sort((a, b) => b.visitTime - a.visitTime),
  }));
}

export function HistoryPage() {
  const recent = useHistoryStore((s) => s.recent);
  const refresh = useHistoryStore((s) => s.refresh);
  const remove = useHistoryStore((s) => s.remove);
  const removeBulk = useHistoryStore((s) => s.removeBulk);

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<HistoryEntry[]>([]);
  const [clearOpen, setClearOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  // Filter & Selection State
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'yesterday' | 'week' | 'custom'>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  useEffect(() => {
    refresh(2000); // Load up to 2000 entries
  }, [refresh]);

  useEffect(() => {
    requestIdRef.current += 1;
    const reqId = requestIdRef.current;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const r = await window.bridge.searchHistory(query);
      if (reqId === requestIdRef.current) {
        setSearchResults(r);
      }
    }, 200);
  }, [query]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Filter entries based on selected date range
  const filteredRecent = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterday = today - 24 * 60 * 60 * 1000;
    const sevenDaysAgo = today - 7 * 24 * 60 * 60 * 1000;

    return recent.filter((item) => {
      const t = item.visitTime;
      if (dateFilter === 'today') return t >= today;
      if (dateFilter === 'yesterday') return t >= yesterday && t < today;
      if (dateFilter === 'week') return t >= sevenDaysAgo;
      if (dateFilter === 'custom' && customStart && customEnd) {
        const start = new Date(customStart).getTime();
        const end = new Date(customEnd).getTime() + 24 * 60 * 60 * 1000 - 1; // End of selected day
        return t >= start && t <= end;
      }
      return true;
    });
  }, [recent, dateFilter, customStart, customEnd]);

  const itemsToRender = query.trim().length > 0 ? searchResults : filteredRecent;
  const groups = useMemo(() => groupByDate(itemsToRender), [itemsToRender]);

  const navigate = (url: string) => {
    const id = useBrowserStore.getState().activeTabId;
    if (id) {
      window.bridge.navigate({ tabId: id, url, windowId: window.bridge.windowId });
      useBrowserStore.getState().updateTab(id, { url, isInternal: false, loading: true });
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === itemsToRender.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(itemsToRender.map((e) => e.id));
    }
  };

  const handleSelectEntry = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDeleteSelected = async () => {
    if (confirm(`Delete ${selectedIds.length} history items?`)) {
      await removeBulk(selectedIds);
      setSelectedIds([]);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-10 px-8">
      {/* Sliding Bulk Selection Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 bg-surface-elevated border border-border-subtle shadow-2xl px-6 py-3 rounded-full animate-in slide-in-from-top duration-200">
          <span className="text-sm font-medium">
            {selectedIds.length} selected
          </span>
          <div className="h-4 w-px bg-border-subtle" />
          <button
            onClick={handleDeleteSelected}
            className="flex items-center gap-1.5 text-sm text-red-500 hover:text-red-600 font-medium px-2 py-1 rounded hover:bg-red-500/10 transition-colors"
          >
            <Trash2 size={14} />
            Delete Selected
          </button>
          <button
            onClick={() => setSelectedIds([])}
            className="p-1 rounded-full hover:bg-hover-bg transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <HistoryIcon size={24} className="text-accent-500" />
          <h1 className="text-2xl font-semibold">Browsing History</h1>
          <span className="text-xs text-text-muted">({recent.length} loaded)</span>
        </div>

        {/* Backups */}
        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              const res = await window.bridge.importHistoryJson();
              if (res) refresh(2000);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs hover:bg-hover-bg transition-colors"
          >
            <Upload size={12} />
            Import JSON
          </button>
          <button
            onClick={() => window.bridge.exportHistoryJson()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs hover:bg-hover-bg transition-colors"
          >
            <Download size={12} />
            Export JSON
          </button>
        </div>
      </div>

      <div className="flex gap-8">
        {/* Left Side: Time Filters */}
        <aside className="w-56 flex-none space-y-6">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-text-muted uppercase tracking-wider block px-1 mb-2">
              Time Filters
            </span>
            {[
              { id: 'all', label: 'All History' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'week', label: 'Last 7 days' },
              { id: 'custom', label: 'Custom Range' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setDateFilter(f.id as any)}
                className={cn(
                  'w-full text-left px-3 py-2 rounded-lg text-sm transition',
                  dateFilter === f.id
                    ? 'bg-accent-50 dark:bg-accent-950/40 text-accent-600 dark:text-accent-300 font-medium'
                    : 'text-text-secondary hover:bg-hover-bg hover:text-text-primary'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Custom Date Selection inputs */}
          {dateFilter === 'custom' && (
            <div className="p-3 border border-border-subtle rounded-xl bg-surface-card space-y-3 animate-in fade-in duration-200">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-text-muted">Start Date</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full text-xs p-1.5 border border-border-subtle bg-surface-overlay rounded outline-none focus:border-accent-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-text-muted">End Date</label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full text-xs p-1.5 border border-border-subtle bg-surface-overlay rounded outline-none focus:border-accent-500"
                />
              </div>
            </div>
          )}

          <div className="h-px bg-border-subtle" />

          {/* Clear browsing data trigger */}
          <button
            onClick={() => setClearOpen(true)}
            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-500/10 rounded-lg transition-colors font-medium"
          >
            <Trash2 size={14} />
            Clear browsing data
          </button>
        </aside>

        {/* Right Side: Search and List */}
        <main className="flex-1 min-w-0">
          <div className="relative mb-6">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search history entries..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-border-subtle bg-surface-overlay
                text-sm outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 inline-flex items-center justify-center rounded text-text-muted hover:bg-hover-bg"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {itemsToRender.length === 0 ? (
            <div className="text-center py-16 text-text-muted">
              <HistoryIcon size={40} className="mx-auto mb-3 opacity-40" />
              <div className="text-sm font-medium text-text-secondary">No history found</div>
              <p className="text-2xs mt-1">Try resetting search or filters.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Select All */}
              <div className="flex items-center gap-3 px-4 py-1 text-xs text-text-secondary select-none">
                <button
                  onClick={handleSelectAll}
                  className="flex items-center gap-2 hover:text-text-primary transition-colors"
                >
                  {selectedIds.length === itemsToRender.length ? (
                    <CheckSquare size={14} className="text-accent-500" />
                  ) : (
                    <Square size={14} />
                  )}
                  <span>Select All ({itemsToRender.length})</span>
                </button>
              </div>

              {/* Grouped history lists */}
              <div className="space-y-8">
                {groups.map((g) => (
                  <section key={g.label}>
                    <h2 className="text-xs font-semibold text-text-secondary mb-3 px-1">{g.label}</h2>
                    <ul className="rounded-xl border border-border-subtle/60 bg-surface-elevated divide-y divide-border-subtle/60 overflow-hidden">
                      {g.items.map((e) => {
                        const isChecked = selectedIds.includes(e.id);
                        return (
                          <li
                            key={e.id}
                            className="group flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors"
                          >
                            <button
                              onClick={() => handleSelectEntry(e.id)}
                              className="text-text-muted hover:text-text-primary p-0.5 rounded transition-colors shrink-0"
                            >
                              {isChecked ? (
                                <CheckSquare size={14} className="text-accent-500" />
                              ) : (
                                <Square size={14} />
                              )}
                            </button>

                            <span className="text-2xs text-text-muted tabular-nums w-10 flex-none shrink-0">
                              {new Date(e.visitTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>

                            <Favicon url={e.url} src={e.favicon} size={16} />

                            <button
                              onClick={() => navigate(e.url)}
                              className="flex-1 min-w-0 flex items-center gap-2 text-left hover:text-accent-500"
                            >
                              <span className="truncate text-sm text-text-primary font-medium">
                                {highlight(e.title || stripProtocolForDisplay(e.url), query)}
                              </span>
                              <span className="text-2xs text-text-muted truncate">
                                {stripProtocolForDisplay(e.url)}
                              </span>
                            </button>

                            <button
                              onClick={() => remove(e.id)}
                              className={cn(
                                'h-7 w-7 inline-flex items-center justify-center rounded shrink-0',
                                'text-text-muted hover:text-red-500 hover:bg-red-500/10',
                                'opacity-0 group-hover:opacity-100 transition-opacity'
                              )}
                              aria-label="Remove from history"
                            >
                              <X size={14} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      <ClearDataModal open={clearOpen} onClose={() => setClearOpen(false)} />
    </div>
  );
}

function highlight(text: string, query?: string) {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="font-semibold text-text-primary bg-yellow-500/25 rounded px-0.5">{text.slice(idx, idx + query.length)}</span>
      {text.slice(idx + query.length)}
    </>
  );
}
