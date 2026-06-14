import { useState, useRef, useEffect } from 'react';
import { ChevronsRight } from 'lucide-react';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { useActiveTab } from '@/hooks/useActiveTab';
import { useBrowserStore } from '@/stores/browserStore';
import { BookmarkItem } from './BookmarkItem';
import { ContextMenu, type MenuItem } from '@/components/shared/ContextMenu';

export function BookmarksBar() {
  const bookmarks = useBookmarkStore((s) => s.bookmarks);
  const activeTab = useActiveTab();
  const isNTP = activeTab?.url === 'chrome://newtab';
  const bar = bookmarks.filter((b) => b.folder === 'Bookmarks bar');
  const containerRef = useRef<HTMLDivElement>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ url: string; x: number; y: number } | null>(null);
  const [visibleCount, setVisibleCount] = useState(bar.length);

  // Fit-as-many heuristic: measure on resize
  useEffect(() => {
    if (!containerRef.current) return;
    const calc = () => {
      const w = containerRef.current?.clientWidth ?? 0;
      // ~ avg 130px per chip
      setVisibleCount(Math.max(0, Math.min(bar.length, Math.floor(w / 110))));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [bar.length]);

  const visible = bar.slice(0, visibleCount);
  const overflow = bar.slice(visibleCount);

  const open = (url: string) => {
    const activeId = useBrowserStore.getState().activeTabId;
    if (activeId) {
      window.bridge.navigate({ tabId: activeId, url, windowId: window.bridge.windowId });
      useBrowserStore.getState().updateTab(activeId, { url, isInternal: false, loading: true });
    }
  };
  const openInNewTab = async (url: string) => {
    const r = await window.bridge.createTab({ url, windowId: window.bridge.windowId });
    useBrowserStore.getState().addTab({
      id: r.tabId, windowId: window.bridge.windowId, url, title: '', favicon: null, loading: true,
      canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: false,
    });
    useBrowserStore.getState().setActiveTab(r.tabId);
  };

  return (
    <div
      className="h-7 px-2 flex items-center gap-0.5 border-b border-transparent"
      style={{ background: 'rgb(var(--toolbar-bg))' }}
    >
      <div ref={containerRef} className="flex-1 min-w-0 flex items-center gap-0.5 overflow-hidden no-drag">
        {visible.length === 0 && (
          <span className="text-2xs text-text-muted px-2">Bookmark this page (★) to fill the bar</span>
        )}
        {visible.map((b) => (
          <BookmarkItem
            key={b.id}
            bookmark={b}
            onClick={() => open(b.url)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ url: b.url, x: e.clientX, y: e.clientY });
            }}
          />
        ))}
      </div>

      {overflow.length > 0 && (
        <div className="relative no-drag">
          <button
            onClick={() => setOverflowOpen((p) => !p)}
            className="h-6 w-6 inline-flex items-center justify-center rounded-md text-text-secondary hover:bg-surface-hover"
            aria-label="More bookmarks"
          >
            <ChevronsRight size={14} />
          </button>
          {overflowOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOverflowOpen(false)} />
              <div className="absolute right-0 top-full mt-1 z-50 min-w-[220px] rounded-xl glass shadow-soft-lg py-1.5">
                {overflow.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => {
                      open(b.url);
                      setOverflowOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-sm text-left text-text-primary hover:bg-surface-hover truncate"
                  >
                    {b.title}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <ContextMenu
        open={!!contextMenu}
        position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : { x: 0, y: 0 }}
        onClose={() => setContextMenu(null)}
        items={
          contextMenu
            ? ([
                { label: 'Open', onSelect: () => open(contextMenu.url) },
                { label: 'Open in new tab', onSelect: () => openInNewTab(contextMenu.url) },
                { type: 'separator' },
                {
                  label: 'Delete',
                  destructive: true,
                  onSelect: () => useBookmarkStore.getState().remove(contextMenu.url),
                },
              ] as MenuItem[])
            : []
        }
        width={200}
      />
    </div>
  );
}
