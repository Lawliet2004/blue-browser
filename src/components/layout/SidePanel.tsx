import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Bookmark,
  List,
  History as HistoryIcon,
  Sparkles,
  ChevronDown
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useBrowserStore } from '@/stores/browserStore';
import { IconButton } from '@/components/shared/IconButton';
import { useActiveTab } from '@/hooks/useActiveTab';
import { SIDE_PANEL_WIDTH } from '@/lib/constants/layout';

import { BookmarksPanelView } from './BookmarksPanelView';
import { ReadingListPanelView } from './ReadingListPanelView';
import { HistoryPanelView } from './HistoryPanelView';
import { AiAssistantPanelView } from './AiAssistantPanelView';

interface SidePanelProps {
  shellHeight: number;
}

const VIEWS = [
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { id: 'reading-list', label: 'Reading List', icon: List },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'ai', label: 'AI Assistant', icon: Sparkles },
] as const;

type SidePanelView = typeof VIEWS[number]['id'];

export function SidePanel({ shellHeight }: SidePanelProps) {
  const {
    sidePanelOpen,
    setSidePanelOpen,
    sidePanelView,
    setSidePanelView,
    activeTabId,
  } = useBrowserStore(
    useShallow((s) => ({
      sidePanelOpen: s.sidePanelOpen,
      setSidePanelOpen: s.setSidePanelOpen,
      sidePanelView: s.sidePanelView,
      setSidePanelView: s.setSidePanelView,
      activeTabId: s.activeTabId,
    }))
  );
  const activeTab = useActiveTab();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const lastOverlayOffsetRef = useRef(0);

  // Sync CSS custom property when panel opens/closes (not per-frame)
  useEffect(() => {
    const w = sidePanelOpen ? SIDE_PANEL_WIDTH : 0;
    document.documentElement.style.setProperty('--side-panel-visual-width', `${w}px`);
  }, [sidePanelOpen]);

  // Update overlay offset during animation to prevent BrowserView jump
  const handleAnimationUpdate = useCallback((latest: { x?: number }) => {
    if (typeof latest.x !== 'number') return;
    const offset = Math.round(SIDE_PANEL_WIDTH - latest.x);
    if (Math.abs(offset - lastOverlayOffsetRef.current) >= 1) {
      lastOverlayOffsetRef.current = offset;
      window.bridge.setOverlayState({ rightOffset: offset });
    }
  }, []);

  // Close selector dropdown on click outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleNavigate = (url: string) => {
    if (activeTabId) {
      window.bridge.navigate({
        tabId: activeTabId,
        url,
        windowId: window.bridge.windowId,
      });
    }
  };

  const currentViewObj = VIEWS.find((v) => v.id === sidePanelView) || VIEWS[0];

  return (
    <AnimatePresence>
      {sidePanelOpen && (
        <motion.aside
          initial={{ x: SIDE_PANEL_WIDTH }}
          animate={{ x: 0 }}
          exit={{ x: SIDE_PANEL_WIDTH }}
          transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
          onUpdate={handleAnimationUpdate}
          onAnimationComplete={() => {
            const offset = sidePanelOpen ? SIDE_PANEL_WIDTH : 0;
            lastOverlayOffsetRef.current = offset;
            window.bridge.setOverlayState({ rightOffset: offset });
          }}
          className="fixed right-0 bottom-0 z-40 flex flex-col bg-surface-base border-l border-border-subtle select-none overflow-hidden"
          style={{ top: shellHeight, width: SIDE_PANEL_WIDTH }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle bg-surface-overlay/80 backdrop-blur-md">
            {/* View Selector Dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.04] text-xs font-semibold text-text-primary transition-colors active:scale-95"
                aria-label="Select panel view"
                aria-haspopup="true"
                aria-expanded={menuOpen}
              >
                <currentViewObj.icon size={14} className="text-accent-500" />
                <span>{currentViewObj.label}</span>
                <ChevronDown size={12} className="text-text-secondary" />
              </button>

              {menuOpen && (
                <div className="absolute left-0 mt-1 w-44 rounded-xl border border-border-subtle bg-surface-base shadow-soft-xl py-1 z-50 animate-in fade-in slide-in-from-top-2 duration-100">
                  {VIEWS.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => {
                        setSidePanelView(v.id);
                        setMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors ${
                        sidePanelView === v.id ? 'text-accent-500 bg-accent-50/50 dark:bg-accent-500/10' : 'text-text-primary'
                      }`}
                    >
                      <v.icon size={13} />
                      <span>{v.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Close Button */}
            <IconButton
              onClick={() => setSidePanelOpen(false)}
              aria-label="Close side panel"
              className="hover:bg-black/[0.05] dark:hover:bg-white/[0.05] rounded-lg transition-transform active:scale-95"
            >
              <X size={14} />
            </IconButton>
          </div>

          {/* View Content */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 bg-surface-base">
            {sidePanelView === 'bookmarks' && (
              <BookmarksPanelView onNavigate={handleNavigate} />
            )}
            {sidePanelView === 'reading-list' && (
              <ReadingListPanelView activeTab={activeTab} onNavigate={handleNavigate} />
            )}
            {sidePanelView === 'history' && (
              <HistoryPanelView onNavigate={handleNavigate} />
            )}
            {sidePanelView === 'ai' && (
              <AiAssistantPanelView activeTab={activeTab} activeTabId={activeTabId} onNavigate={handleNavigate} />
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
