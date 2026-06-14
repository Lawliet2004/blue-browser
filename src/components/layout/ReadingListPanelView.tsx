import { useEffect } from 'react';
import { Plus, List, Check, Trash2 } from 'lucide-react';
import { useReadingListStore } from '@/stores/readingListStore';
import { Tooltip } from '@/components/shared/Tooltip';

interface ReadingListPanelViewProps {
  activeTab?: any;
  onNavigate: (url: string) => void;
}

export function ReadingListPanelView({ activeTab, onNavigate }: ReadingListPanelViewProps) {
  const items = useReadingListStore((s) => s.items);
  const refresh = useReadingListStore((s) => s.refresh);
  const add = useReadingListStore((s) => s.add);
  const remove = useReadingListStore((s) => s.remove);
  const updateStatus = useReadingListStore((s) => s.updateStatus);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleAddCurrent = async () => {
    if (!activeTab || activeTab.isInternal) return;
    await add({
      url: activeTab.url,
      title: activeTab.title || activeTab.url,
      favicon: activeTab.favicon,
    });
  };

  const unread = items.filter((x) => x.readStatus === 0);
  const read = items.filter((x) => x.readStatus === 1);

  const canAddCurrent = activeTab && !activeTab.isInternal && activeTab.url;
  const isCurrentAlreadyAdded = items.some((x) => x.url === activeTab?.url);

  return (
    <div className="flex flex-col h-full p-3 space-y-4">
      {/* Add current tab button */}
      <button
        disabled={!canAddCurrent || isCurrentAlreadyAdded}
        onClick={handleAddCurrent}
        aria-label={isCurrentAlreadyAdded ? 'Current tab added' : 'Add current tab to reading list'}
        className={`w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-semibold transition active:scale-[0.98] ${
          isCurrentAlreadyAdded
            ? 'border-border-subtle bg-black/[0.02] dark:bg-white/[0.02] text-text-secondary cursor-not-allowed'
            : canAddCurrent
            ? 'border-accent-500/20 bg-accent-50 hover:bg-accent-100/80 dark:bg-accent-500/10 dark:hover:bg-accent-500/20 text-accent-600 dark:text-accent-400'
            : 'border-border-subtle bg-black/[0.01] text-text-secondary cursor-not-allowed'
        }`}
      >
        <Plus size={14} />
        <span>
          {isCurrentAlreadyAdded ? 'Current tab added' : 'Add current tab'}
        </span>
      </button>

      {/* Reading list sections */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {items.length === 0 && (
          <div className="text-center py-12 text-xs text-text-secondary">
            Your reading list is empty
          </div>
        )}

        {/* Unread Section */}
        {unread.length > 0 && (
          <div className="space-y-1.5">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-text-secondary px-1">
              Unread ({unread.length})
            </h4>
            <div className="space-y-1">
              {unread.map((item) => (
                <div
                  key={item.id}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-left text-xs group transition"
                >
                  <button
                    onClick={() => onNavigate(item.url)}
                    className="flex-1 flex items-center gap-2.5 min-w-0"
                  >
                    {item.favicon ? (
                      <img
                        src={item.favicon}
                        alt=""
                        className="w-4 h-4 rounded-sm flex-none bg-white object-contain"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <List size={13} className="text-text-secondary flex-none" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-text-primary truncate group-hover:text-accent-500 transition-colors">
                        {item.title}
                      </div>
                      <div className="text-[9px] text-text-secondary truncate mt-0.5">
                        {new URL(item.url).hostname}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 flex-none ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Tooltip content="Mark as read">
                      <button
                        onClick={() => item.id && updateStatus(item.id, 1)}
                        aria-label="Mark as read"
                        className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-text-secondary hover:text-emerald-500 transition-colors"
                      >
                        <Check size={12} />
                      </button>
                    </Tooltip>
                    <Tooltip content="Delete">
                      <button
                        onClick={() => remove(item.url)}
                        aria-label="Delete"
                        className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-text-secondary hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={12} />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Read Section */}
        {read.length > 0 && (
          <div className="space-y-1.5">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-text-secondary px-1">
              Pages Read ({read.length})
            </h4>
            <div className="space-y-1 opacity-70 hover:opacity-100 transition-opacity">
              {read.map((item) => (
                <div
                  key={item.id}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-left text-xs group transition"
                >
                  <button
                    onClick={() => onNavigate(item.url)}
                    className="flex-1 flex items-center gap-2.5 min-w-0"
                  >
                    {item.favicon ? (
                      <img
                        src={item.favicon}
                        alt=""
                        className="w-4 h-4 rounded-sm flex-none bg-white object-contain line-through"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <List size={13} className="text-text-secondary flex-none" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-text-secondary line-through truncate">
                        {item.title}
                      </div>
                      <div className="text-[9px] text-text-secondary truncate mt-0.5">
                        {new URL(item.url).hostname}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 flex-none ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Tooltip content="Mark as unread">
                      <button
                        onClick={() => item.id && updateStatus(item.id, 0)}
                        aria-label="Mark as unread"
                        className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-text-secondary hover:text-accent-500 transition-colors"
                      >
                        <List size={12} />
                      </button>
                    </Tooltip>
                    <Tooltip content="Delete">
                      <button
                        onClick={() => remove(item.url)}
                        aria-label="Delete"
                        className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-text-secondary hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={12} />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
