import { useState, useEffect } from 'react';
import { Search, Bookmark, ExternalLink } from 'lucide-react';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { Favicon } from '@/components/shared/Favicon';

interface BookmarksPanelViewProps {
  onNavigate: (url: string) => void;
}

export function BookmarksPanelView({ onNavigate }: BookmarksPanelViewProps) {
  const bookmarks = useBookmarkStore((s) => s.bookmarks);
  const refresh = useBookmarkStore((s) => s.refresh);
  const [q, setQ] = useState('');

  useEffect(() => {
    refresh();
  }, [refresh]);

  const filtered = bookmarks.filter(
    (b) =>
      b.title.toLowerCase().includes(q.toLowerCase()) ||
      b.url.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full p-3 space-y-3">
      {/* Search box */}
      <div className="relative">
        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search bookmarks..."
          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-border-subtle bg-black/[0.02] dark:bg-white/[0.02] text-xs focus:outline-none focus:border-accent-500 focus:bg-surface-base transition text-text-primary"
        />
      </div>

      {/* Bookmarks List */}
      <div className="flex-1 overflow-y-auto space-y-1 pr-1">
        {filtered.length === 0 ? (
          <div className="text-center py-8 text-xs text-text-secondary">
            No bookmarks found
          </div>
        ) : (
          filtered.map((b) => (
            <button
              key={b.id || b.url}
              onClick={() => onNavigate(b.url)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-left text-xs text-text-primary transition group active:scale-[0.99]"
            >
              {b.favicon ? (
                <img
                  src={b.favicon}
                  alt=""
                  className="w-4 h-4 rounded-sm flex-none bg-white object-contain"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <Bookmark size={13} className="text-text-secondary flex-none" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate group-hover:text-accent-500 transition-colors">
                  {b.title}
                </div>
                <div className="text-[10px] text-text-secondary truncate mt-0.5">
                  {b.url}
                </div>
              </div>
              <ExternalLink size={10} className="text-text-secondary opacity-0 group-hover:opacity-100 transition-opacity flex-none" />
            </button>
          ))
        )}
      </div>
    </div>
  );
}
