import { Bookmark } from 'lucide-react';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { Favicon } from '@/components/shared/Favicon';
import { getDomain } from '@/lib/url';
import { WidgetShell } from './WidgetShell';

interface BookmarksWidgetProps {
  onNavigate: (url: string) => void;
}

export function BookmarksWidget({ onNavigate }: BookmarksWidgetProps) {
  const bookmarks = useBookmarkStore((s) => s.bookmarks);
  const items = bookmarks.slice(0, 6);

  return (
    <WidgetShell
      title="Bookmarks"
      icon={<Bookmark size={16} className="text-text-secondary" />}
      isEmpty={items.length === 0}
      emptyMessage="No bookmarks yet."
      action={
        <button
          onClick={() => onNavigate('chrome://bookmarks')}
          className="text-[10px] text-accent-500 hover:text-accent-400 transition-colors"
        >
          View all
        </button>
      }
    >
      <div className="space-y-1">
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.url)}
            className="w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
          >
            <Favicon url={item.url} size={18} rounded />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-text-primary truncate">{item.title || getDomain(item.url)}</p>
            </div>
          </button>
        ))}
      </div>
    </WidgetShell>
  );
}
