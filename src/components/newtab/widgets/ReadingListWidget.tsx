import { useEffect } from 'react';
import { BookOpen, Check } from 'lucide-react';
import { useReadingListStore } from '@/stores/readingListStore';
import { Favicon } from '@/components/shared/Favicon';
import { getDomain } from '@/lib/url';
import { WidgetShell } from './WidgetShell';

interface ReadingListWidgetProps {
  onNavigate: (url: string) => void;
}

export function ReadingListWidget({ onNavigate }: ReadingListWidgetProps) {
  const { items, refresh, updateStatus } = useReadingListStore();

  useEffect(() => {
    refresh();
  }, [refresh]);

  const unread = items.filter((i) => i.readStatus === 0).slice(0, 5);

  return (
    <WidgetShell
      title="Reading List"
      icon={<BookOpen size={16} className="text-text-secondary" />}
      isEmpty={unread.length === 0}
      emptyMessage="Reading list is empty."
    >
      <div className="space-y-1">
        {unread.map((item) => (
          <div
            key={item.id}
            className="w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors group"
          >
            <Favicon url={item.url} size={18} rounded />
            <button
              onClick={() => onNavigate(item.url)}
              className="flex-1 min-w-0 text-left"
            >
              <p className="text-xs font-medium text-text-primary truncate">{item.title || getDomain(item.url)}</p>
              <p className="text-[10px] text-text-muted truncate">{getDomain(item.url)}</p>
            </button>
            <button
              onClick={() => item.id != null && updateStatus(item.id, 1)}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              title="Mark as read"
            >
              <Check size={12} className="text-text-muted" />
            </button>
          </div>
        ))}
      </div>
    </WidgetShell>
  );
}
