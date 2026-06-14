import { memo, useState } from 'react';
import { motion } from 'framer-motion';
import { Star, PanelRight, Languages, BookOpen, Columns2 } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';
import { BookmarkModal } from '@/components/bookmarks/BookmarkModal';
import { BrowserMenu } from './BrowserMenu';
import { ExtensionsButton } from './ExtensionsButton';
import { useActiveTab } from '@/hooks/useActiveTab';
import { cn } from '@/lib/cn';


export const PageActions = memo(function PageActions() {
  const activeTab = useActiveTab();
  const isBookmarked = useBookmarkStore((s) => (activeTab ? s.isBookmarked(activeTab.url) : false));
  const offerToTranslate = useSettingsStore((s) => s.settings.offerToTranslate);
  const [bookmarkModalOpen, setBookmarkModalOpen] = useState(false);
  const splitTabId = useBrowserStore((s) => s.splitTabId);
  const tabs = useBrowserStore((s) => s.tabs);
  const translateOpen = useBrowserStore((s) => s.translateOpen);
  const sidePanelOpen = useBrowserStore((s) => s.sidePanelOpen);
  const setTranslateOpen = useBrowserStore((s) => s.setTranslateOpen);
  const setSidePanelOpen = useBrowserStore((s) => s.setSidePanelOpen);

  const canBookmark = !!activeTab && !activeTab.isInternal && activeTab.url;
  const canRead = !!activeTab && activeTab.url?.startsWith('https://');

  const handleReaderClick = () => {
    if (!activeTab || !canRead) return;
    const readerUrl = `chrome://reader?url=${encodeURIComponent(activeTab.url)}`;
    window.bridge.navigate({ tabId: activeTab.id, windowId: activeTab.windowId, url: readerUrl });
  };

  const handleBookmarkClick = async () => {
    if (!activeTab || !canBookmark) return;
    if (!isBookmarked) {
      await useBookmarkStore.getState().add({
        url: activeTab.url,
        title: activeTab.title || activeTab.url,
        favicon: activeTab.favicon,
        folder: 'Bookmarks bar',
        createdAt: Date.now(),
        position: 0,
      });
    }
    setBookmarkModalOpen(true);
  };

  return (
    <div className="flex items-center gap-1 flex-none">
      <Tooltip content={isBookmarked ? 'Edit bookmark' : 'Bookmark this tab'} shortcut="Ctrl+D">
        <IconButton
          onClick={handleBookmarkClick}
          disabled={!canBookmark}
          aria-label="Bookmark"
          className={cn(isBookmarked && 'text-accent-500')}
        >
          <motion.div
            key={isBookmarked ? 'on' : 'off'}
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 600, damping: 18 }}
          >
            <Star
              size={15}
              strokeWidth={2}
              fill={isBookmarked ? 'currentColor' : 'none'}
            />
          </motion.div>
        </IconButton>
      </Tooltip>

      <Tooltip content="Enter reader mode">
        <IconButton
          onClick={handleReaderClick}
          disabled={!canRead}
          aria-label="Reader mode"
          active={activeTab?.url.startsWith('chrome://reader')}
        >
          <BookOpen size={15} strokeWidth={2} />
        </IconButton>
      </Tooltip>

      {offerToTranslate && (
        <Tooltip content="Translate page">
          <IconButton
            onClick={() => setTranslateOpen(!translateOpen)}
            aria-label="Translate page"
            active={translateOpen}
          >
            <Languages size={15} strokeWidth={2} />
          </IconButton>
        </Tooltip>
      )}

      <ExtensionsButton />

      <Tooltip content="Side panel">
        <IconButton
          onClick={() => setSidePanelOpen(!sidePanelOpen)}
          aria-label="Side panel"
          active={sidePanelOpen}
        >
          <PanelRight size={15} strokeWidth={2} />
        </IconButton>
      </Tooltip>

      <Tooltip content={splitTabId ? 'Exit Split View' : 'Split View'}>
        <IconButton
          onClick={() => {
            const state = useBrowserStore.getState();
            const activeId = state.activeTabId;
            if (!activeId) return;
            if (state.splitTabId) {
              state.setSplitTabId(null);
              window.bridge.setSplitView({ primaryTabId: activeId, secondaryTabId: null });
            } else {
              const tabs = state.tabs;
              const idx = tabs.findIndex((t) => t.id === activeId);
              const secondTab = idx > 0 ? tabs[idx - 1] : tabs[idx + 1];
              if (!secondTab) return;
              state.setSplitTabId(secondTab.id);
              window.bridge.setSplitView({ primaryTabId: activeId, secondaryTabId: secondTab.id });
            }
          }}
          aria-label="Split view"
          active={!!splitTabId}
          disabled={tabs.length < 2}
        >
          <Columns2 size={15} strokeWidth={2} />
        </IconButton>
      </Tooltip>

      <BrowserMenu />

      {activeTab && (
        <BookmarkModal
          open={bookmarkModalOpen}
          onClose={() => setBookmarkModalOpen(false)}
          tabUrl={activeTab.url}
          tabTitle={activeTab.title}
          tabFavicon={activeTab.favicon}
        />
      )}
    </div>
  );
});
