import { useState, useEffect, useRef } from 'react';
import { Search, History as HistoryIcon, X } from 'lucide-react';

interface HistoryPanelViewProps {
  onNavigate: (url: string) => void;
}

export function HistoryPanelView({ onNavigate }: HistoryPanelViewProps) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try { const data = await window.bridge.searchHistory(q); setResults(data); }
      catch (err) { console.error('Failed to search history:', err); }
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [q]);

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    try { await window.bridge.deleteHistory(id); }
    catch (err) { console.error('Failed to delete history:', err); }
    try { const data = await window.bridge.searchHistory(q); setResults(data); }
    catch (err) { console.error('Failed to refresh history after delete:', err); }
  };

  return (
    <div className="flex flex-col h-full p-3 space-y-3">
      {/* Search box */}
      <div className="relative">
        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search history..."
          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-border-subtle bg-black/[0.02] dark:bg-white/[0.02] text-xs focus:outline-none focus:border-accent-500 focus:bg-surface-base transition-colors text-text-primary"
        />
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto space-y-1 pr-1">
        {results.length === 0 ? (
          <div className="text-center py-8 text-xs text-text-secondary">
            No history entries found
          </div>
        ) : (
          results.map((h) => (
            <div
              key={h.id}
              onClick={() => onNavigate(h.url)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-left text-xs text-text-primary cursor-pointer group transition-colors"
            >
              <HistoryIcon size={13} className="text-text-secondary flex-none" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate group-hover:text-accent-500 transition-colors">
                  {h.title || getDomainName(h.url)}
                </div>
                <div className="text-[9px] text-text-secondary truncate mt-0.5">
                  {h.url}
                </div>
              </div>
              <button
                onClick={(e) => handleDelete(e, h.id)}
                aria-label="Delete history entry"
                className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.05] text-text-secondary hover:text-red-500 transition-colors flex-none"
              >
                <X size={11} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function getDomainName(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
