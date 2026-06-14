import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { VenetianMask } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { SIDE_PANEL_WIDTH } from '@/lib/constants/layout';
import { TabStrip } from '@/components/tabs/TabStrip';
import { VerticalTabStrip } from '@/components/tabs/VerticalTabStrip';
import { NavButtons } from '@/components/toolbar/NavButtons';
import { Omnibox } from '@/components/toolbar/Omnibox';
import { PageActions } from '@/components/toolbar/PageActions';
import { BookmarksBar } from '@/components/bookmarks/BookmarksBar';
import { ContentArea } from '@/components/layout/ContentArea';
import { FindBar } from '@/components/toolbar/FindBar';
import { DownloadShelf } from '@/components/downloads/DownloadShelf';
import { LoadingProgressBar } from '@/components/layout/LoadingProgressBar';
import { PasswordSavePrompt } from '@/components/passwords/PasswordSavePrompt';
import { PasskeySavePrompt } from '@/components/passwords/PasskeySavePrompt';
import { PasskeySelectPrompt } from '@/components/passwords/PasskeySelectPrompt';
import { AutofillSavePrompt } from '@/components/passwords/AutofillSavePrompt';
import { TabSearchPopover } from '@/components/tabs/TabSearchPopover';
import { SidePanel } from '@/components/layout/SidePanel';
import { TaskManagerOverlay } from '@/components/toolbar/TaskManagerOverlay';
import { CommandPalette } from '@/components/shared/CommandPalette';
import { TabStacksPanel } from '@/components/shared/TabStacksPanel';
import { TranslationOverlay } from '@/components/toolbar/TranslationOverlay';
import { CastOverlay } from '@/components/toolbar/CastOverlay';

import { cn } from '@/lib/cn';
import { useActiveTab } from '@/hooks/useActiveTab';

/**
 * The frameless top of the browser window:
 */
export function BrowserShell() {
  const shellRef = useRef<HTMLDivElement>(null);
  const showBookmarksBar = useSettingsStore((s) => s.settings.showBookmarksBar);
  const tabLayout = useSettingsStore((s) => s.settings.tabLayout);
  const sidebarCollapsed = useSettingsStore((s) => s.settings.sidebarCollapsed);
  const sidebarWidthSetting = useSettingsStore((s) => s.settings.sidebarWidth);
  const activeTab = useActiveTab();
  const findBarOpen = useBrowserStore((s) => s.findBarOpen);
  const translateOpen = useBrowserStore((s) => s.translateOpen);
  const setTranslateOpen = useBrowserStore((s) => s.setTranslateOpen);
  const castOpen = useBrowserStore((s) => s.castOpen);
  const setCastOpen = useBrowserStore((s) => s.setCastOpen);
  const isVertical = tabLayout === 'vertical';
  const normalizedSidebarWidth = Number.isFinite(sidebarWidthSetting) ? sidebarWidthSetting : 276;

  const [shellHeight, setShellHeight] = useState(68);
  const [sidebarWidth, setSidebarWidth] = useState(isVertical ? (sidebarCollapsed ? 52 : normalizedSidebarWidth) : 0);
  const [tabSearchOpen, setTabSearchOpen] = useState(false);
  const [taskManagerOpen, setTaskManagerOpen] = useState(false);
  const isIncognito = new URLSearchParams(window.location.search).get('incognito') === 'true';

  const hasMountedRef = useRef(false);
  const lastSentHeightRef = useRef(-1);

  const syncShellMetrics = useCallback((measuredHeight?: number) => {
    if (!shellRef.current && !measuredHeight) return;
    const height = Math.max(36, Math.round(measuredHeight ?? shellRef.current!.getBoundingClientRect().height));
    if (lastSentHeightRef.current === height) return;
    lastSentHeightRef.current = height;
    setShellHeight(height);
    window.bridge.setShellHeight(height);
  }, []);

  useLayoutEffect(() => {
    if (!shellRef.current) return;
    let rafId: number | null = null;
    const ro = new ResizeObserver(([entry]) => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        syncShellMetrics(entry.contentRect.height);
      });
    });
    ro.observe(shellRef.current);
    syncShellMetrics();
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => syncShellMetrics(), 50);
    };
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      if (resizeTimer) clearTimeout(resizeTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [syncShellMetrics]);

  useEffect(() => {
    syncShellMetrics();
  }, [showBookmarksBar, syncShellMetrics]);

  const handleSidebarWidthChange = useCallback((width: number) => {
    if (!Number.isFinite(width) || width < 0) return;
    const intWidth = Math.floor(width); // Zod schema requires .int()
    if (intWidth > 2000) return;
    window.bridge.setShellLeftOffset(intWidth);
    setSidebarWidth(intWidth);
  }, []);

  useEffect(() => {
    if (!isVertical) {
      setSidebarWidth(0);
      window.bridge.setShellLeftOffset(0);
      return;
    }

    const targetWidth = sidebarCollapsed ? 52 : normalizedSidebarWidth;
    setSidebarWidth(targetWidth);
    window.bridge.setShellLeftOffset(targetWidth);
  }, [isVertical, sidebarCollapsed, normalizedSidebarWidth]);

  useEffect(() => {
    return window.bridge.onWindowStateChanged(() => {
      syncShellMetrics();
      window.bridge.setShellLeftOffset(isVertical && Number.isFinite(sidebarWidth) ? sidebarWidth : 0);
    });
  }, [syncShellMetrics, isVertical, sidebarWidth]);

  // Global Tab Search shortcut
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setTabSearchOpen((o) => !o);
      }
      // Shift+Esc → Task Manager
      if (e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        setTaskManagerOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        // In Electron, the 'path' property on File objects is the full filesystem path.
        const filePath = (file as File & { path: string }).path;
        if (filePath) {
           const r = await window.bridge.createTab({ 
             url: `file://${filePath}`, 
             windowId: window.bridge.windowId 
           });
           useBrowserStore.getState().addTab({
             id: r.tabId, windowId: window.bridge.windowId, url: `file://${filePath}`, title: file.name, favicon: null,
             loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: false,
           });
           useBrowserStore.getState().setActiveTab(r.tabId);
        }
      }
    }
  };

  return (
    <div
      className="h-full w-full flex flex-row overflow-hidden bg-background"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {isVertical && (
        <VerticalTabStrip onWidthChange={handleSidebarWidthChange} />
      )}

      <div className="main-browser flex-1 min-w-0 flex flex-col h-full relative">
        <div
          ref={shellRef}
          className="flex-none z-50 select-none relative"
          style={{ background: 'rgb(var(--tabbar-bg))' }}
        >
          {isVertical ? (
            <div
              className="toolbar h-11 flex items-stretch drag border-b-0"
              style={{ background: 'linear-gradient(to bottom, rgb(var(--toolbar-bg)), rgb(var(--surface-overlay) / 0.9))' }}
            >
              <div className="flex-1 min-w-0 flex items-center gap-1.5 px-2 no-drag">
                <NavButtons />
                <Omnibox />
                <PageActions />
              </div>
              {isIncognito && (
                <div className="flex items-center px-3 text-text-secondary" title="Incognito Mode">
                  <VenetianMask size={16} />
                </div>
              )}
            </div>
          ) : (
            <div
              className="toolbar h-11 flex items-stretch drag border-b-0"
              style={{ background: 'linear-gradient(to bottom, rgb(var(--toolbar-bg)), rgb(var(--surface-overlay) / 0.9))' }}
            >
              <div className="flex items-center gap-1 px-2 flex-none no-drag">
                <NavButtons />
              </div>
              <TabStrip />
              <div className="flex items-center px-2 flex-none no-drag" style={{ width: SIDE_PANEL_WIDTH }}>
                <Omnibox />
              </div>
              <div className="flex items-center gap-1 px-1 flex-none no-drag">
                <PageActions />
              </div>
              {isIncognito && (
                <div className="flex items-center px-3 text-text-secondary" title="Incognito Mode">
                  <VenetianMask size={16} />
                </div>
              )}
            </div>
          )}
          {showBookmarksBar && <BookmarksBar />}
          <LoadingProgressBar />
        </div>

        <div className="browser-content flex-1 relative min-h-0">
          <ContentArea sidebarWidth={sidebarWidth} shellHeight={shellHeight} />
          <SidePanel shellHeight={shellHeight} />

          {findBarOpen && <FindBar shellHeight={shellHeight} />}
          <PasswordSavePrompt />
          <PasskeySavePrompt />
          <PasskeySelectPrompt />
          <AutofillSavePrompt />
          <DownloadShelf />
          
          <TabSearchPopover open={tabSearchOpen} onClose={() => setTabSearchOpen(false)} />
          <TaskManagerOverlay open={taskManagerOpen} onClose={() => setTaskManagerOpen(false)} />
          <TranslationOverlay open={translateOpen} onClose={() => setTranslateOpen(false)} tabId={activeTab?.id} />
          <CastOverlay open={castOpen} onClose={() => setCastOpen(false)} />

          <CommandPalette />
          <TabStacksPanel shellHeight={shellHeight} />
        </div>
      </div>
    </div>
  );
}
