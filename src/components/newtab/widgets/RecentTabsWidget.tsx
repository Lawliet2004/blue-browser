import { Clock } from 'lucide-react';
import { useHistoryStore } from '@/stores/historyStore';
import { Favicon } from '@/components/shared/Favicon';
import { getDomain } from '@/lib/url';
import { WidgetShell } from './WidgetShell';

interface RecentTabsWidgetProps {
  onNavigate: (url: string) => void;
}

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

export function RecentTabsWidget({ onNavigate }: RecentTabsWidgetProps) {
  const recent = useHistoryStore((s) => s.recent);
  const items = recent
    .filter((h) => !h.url.startsWith('chrome://'))
    .slice(0, 5);

  return (
    <WidgetShell
      title="Recent Tabs"
      icon={<Clock size={16} className="text-text-secondary" />}
      isEmpty={items.length === 0}
      emptyMessage="No recent activity yet."
    >
      <div className="space-y-1">
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.url)}
            className="w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors group"
          >
            <Favicon url={item.url} size={18} rounded />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-text-primary truncate">{item.title || getDomain(item.url)}</p>
              <p className="text-[10px] text-text-muted truncate">{getDomain(item.url)}</p>
            </div>
            <span className="text-[10px] text-text-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              {relativeTime(item.visitTime)}
            </span>
          </button>
        ))}
      </div>
    </WidgetShell>
  );
}
