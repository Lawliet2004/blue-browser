import { useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { PwaInstallModal } from './components/shared/PwaInstallModal';
import { ScreenSharePickerModal } from './components/shared/ScreenSharePickerModal';
import { DeviceChooserModal } from './components/shared/DeviceChooserModal';
import { TaskManagerView } from './components/shared/TaskManagerView';
import { BrowserShell } from './components/layout/BrowserShell';
import { TooltipProvider } from './components/shared/Tooltip';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { useBrowserStore } from './stores/browserStore';
import { useSettingsStore } from './stores/settingsStore';
import { useShortcutStore } from './stores/shortcutStore';
import { useDownloadsStore } from './stores/downloadsStore';
import { usePasswordStore } from './stores/passwordStore';
import { usePasskeyStore } from './stores/passkeyStore';
import { useAutofillStore } from './stores/autofillStore';
import { startSystemThemeListener, startSettingsListener } from './stores/settingsStore';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { MemoryPopoverView } from './components/toolbar/MemoryPopoverView';
import { MediaPopoverWindow } from './components/toolbar/MediaPopoverWindow';
import { BrowserMenuWindow } from './components/toolbar/BrowserMenuWindow';
import { ProfilePopoverWindow } from './components/toolbar/ProfilePopoverWindow';
import { ExtensionsPopoverView } from './components/toolbar/ExtensionsPopoverView';
import { DownloadsPopoverWindow } from './components/toolbar/DownloadsPopoverWindow';

/**
 * Returns the toolbar popup name when the renderer was loaded as a
 * `#toolbar-popup/{name}` window, or null for the main shell. Each popup
 * runs in its own tiny transparent BrowserWindow spawned by
 * popup-window-manager.ts; this hook keeps the dispatch in one place.
 */
function readToolbarPopupName(): string | null {
  const hash = window.location.hash;
  const prefix = '#toolbar-popup/';
  return hash.startsWith(prefix) ? hash.slice(prefix.length) : null;
}

export function App() {
  const isMemoryPopup = window.location.hash.startsWith('#memory-popup');
  const isTaskManager = new URLSearchParams(window.location.search).get('task-manager') === 'true';
  const [bootError, setBootError] = useState<string | null>(null);
  const [pwaPromptVisible, setPwaPromptVisible] = useState(false);
  const [pwaPromptData, setPwaPromptData] = useState<{ url: string; title: string; favicon: string | null }>({
    url: '',
    title: '',
    favicon: null,
  });
  const [screenShareRequest, setScreenShareRequest] = useState<{ requestId: string; url: string } | null>(null);
  const toolbarPopupName = readToolbarPopupName();
  const isToolbarPopup = toolbarPopupName !== null;
  const isPopupWindow = isMemoryPopup || isToolbarPopup || isTaskManager;
  const isSettingsLoaded = useSettingsStore((s) => s.loaded);
  const reduceMotion = useSettingsStore((s) => s.settings.reduceMotion);
  const tabCount = useBrowserStore((s) => s.tabs.length);
  const hasBooted = useRef(false);

  useKeyboardShortcuts();

  useEffect(() => {
    startSystemThemeListener();
    startSettingsListener();
  }, []);

  useEffect(() => {
    if (hasBooted.current && !isPopupWindow && tabCount === 0) {
      window.bridge.windowClose();
    }
  }, [tabCount, isPopupWindow]);

  useEffect(() => {
    if (isPopupWindow) return;
    let mounted = true;
    (async () => {
      try {
        try { await useSettingsStore.getState().refresh(); } catch (err) { console.error('Failed to refresh settings store:', err); }
        try { await useShortcutStore.getState().refresh(); } catch (err) { console.error('Failed to refresh shortcut store:', err); }
      
      let savedGroups: Awaited<ReturnType<typeof window.bridge.getTabGroups>> = [];
      try { savedGroups = await window.bridge.getTabGroups(); } catch (err) { console.error('Failed to load tab groups:', err); }
      if (mounted) useBrowserStore.getState().setTabGroups(savedGroups);
      if (!mounted) return;

      let existingTabs: Awaited<ReturnType<typeof window.bridge.getTabsForWindow>> = [];
      try { existingTabs = await window.bridge.getTabsForWindow(); } catch (err) { console.error('Failed to load tabs for window:', err); }
      if (!mounted) return;

      const settings = useSettingsStore.getState().settings;

      // Collapse sidebar on startup if setting is checked
      if (settings.collapseSidebarOnStartup) {
        useSettingsStore.getState().set('sidebarCollapsed', true);
      }

      // Check startupMode when there are no existing tabs for this window session
      if (!existingTabs || existingTabs.length === 0) {
        if (settings.startupMode === 'continue' && !window.bridge.isIncognito) {
          const sessionTabs = await window.bridge.getSessionTabs();
          if (mounted && sessionTabs && sessionTabs.length > 0) {
            // Sort by orderIndex
            const sorted = [...sessionTabs].sort((a, b) => a.orderIndex - b.orderIndex);
            for (const s of sorted) {
              const result = await window.bridge.createTab({ 
                url: s.url, 
                windowId: window.bridge.windowId,
                pinned: s.isPinned
              });
              useBrowserStore.getState().addTab({
                id: result.tabId,
                windowId: window.bridge.windowId,
                url: s.url,
                title: s.title,
                favicon: s.favicon,
                loading: false,
                canGoBack: false,
                canGoForward: false,
                zoomFactor: 1,
                isInternal: false,
                isPrivate: false,
                pinned: s.isPinned,
                groupId: s.groupId,
                blockedCount: 0,
              });
              if (s.isActive) useBrowserStore.getState().setActiveTab(result.tabId);
            }
            existingTabs = useBrowserStore.getState().tabs;
            if (existingTabs.length > 0 && !useBrowserStore.getState().activeTabId) {
               useBrowserStore.getState().setActiveTab(existingTabs[0].id);
            }
          }
        } else if (settings.startupMode === 'specific' && settings.startupUrls && settings.startupUrls.length > 0) {
          for (let i = 0; i < settings.startupUrls.length; i++) {
            const url = settings.startupUrls[i];
            const result = await window.bridge.createTab({ url, windowId: window.bridge.windowId });
            useBrowserStore.getState().addTab({
              id: result.tabId,
              windowId: window.bridge.windowId,
              url,
              title: url,
              favicon: null,
              loading: false,
              canGoBack: false,
              canGoForward: false,
              zoomFactor: 1,
              isInternal: false,
              isPrivate: false,
              blockedCount: 0,
            });
            if (i === 0) useBrowserStore.getState().setActiveTab(result.tabId);
          }
          existingTabs = useBrowserStore.getState().tabs;
        }
      }

      if (existingTabs && existingTabs.length > 0) {
        // If we restored or loaded startup pages, they are already in the store
        const storeState = useBrowserStore.getState();
        const currentStoreTabs = storeState.tabs;
        if (currentStoreTabs.length === 0) {
          existingTabs.forEach((t) => {
            storeState.addTab(t);
          });
          storeState.setActiveTab(existingTabs[0].id);
          await window.bridge.switchTab(existingTabs[0].id);
        } else {
          if (storeState.activeTabId) await window.bridge.switchTab(storeState.activeTabId);
        }
      } else {
        const initialUrl = window.bridge.isPwa && window.bridge.pwaUrl ? window.bridge.pwaUrl : 'chrome://newtab';
        const id = crypto.randomUUID();
        useBrowserStore.getState().addTab({
          id,
          windowId: window.bridge.windowId,
          url: initialUrl,
          title: window.bridge.isPwa ? 'App' : 'New Tab',
          favicon: null,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          zoomFactor: 1,
          isInternal: !window.bridge.isPwa,
        });
        useBrowserStore.getState().setActiveTab(id);

        try {
          await window.bridge.createTab({ id, url: initialUrl, windowId: window.bridge.windowId });
        } catch (err) {
          if (!mounted) {
            window.bridge.closeTab(id).catch((e) => console.warn('Failed to close startup tab:', e));
          }
        }
      }
      
      hasBooted.current = true;

      const isMax = await window.bridge.windowIsMaximized();
      if (!mounted) return;
      useBrowserStore.getState().setWindowState({ isMaximized: isMax, isFullScreen: false });

      } catch (err) {
        console.error('Boot sequence failed:', err);
        if (mounted) setBootError(String(err));
      }
    })();
    return () => {
      mounted = false;
    };
  }, [isPopupWindow]);

  // Session Saving
  const allTabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  useEffect(() => {
    if (isPopupWindow || !hasBooted.current || window.bridge.isIncognito) return;
    
    const sessionTabs = allTabs.map((t, idx) => ({
      id: t.id,
      profileId: window.bridge.profileId,
      windowId: window.bridge.windowId,
      url: t.url,
      title: t.title,
      favicon: t.favicon,
      isActive: t.id === activeTabId,
      isPinned: t.pinned || false,
      groupId: t.groupId || null,
      orderIndex: idx,
    }));

    const timer = setTimeout(async () => {
      try { await window.bridge.saveSessionTabs(sessionTabs); } catch (err) { console.error('Failed to save session:', err); }
    }, 1000);

    return () => clearTimeout(timer);
  }, [allTabs, activeTabId, isPopupWindow]);

  // Wire IPC events to stores
  useEffect(() => {
    if (isPopupWindow) return;
    const offTab = window.bridge.onTabUpdated((e) => {
      if (e.windowId !== window.bridge.windowId) return;
      useBrowserStore.getState().updateTab(e.tabId, {
        ...(e.url !== undefined && { url: e.url }),
        ...(e.title !== undefined && { title: e.title || 'Untitled' }),
        ...(e.favicon !== undefined && { favicon: e.favicon }),
        ...(e.loading !== undefined && { loading: e.loading }),
        ...(e.muted !== undefined && { muted: e.muted }),
        ...(e.audible !== undefined && { audible: e.audible }),
        ...(e.asleep !== undefined && { asleep: e.asleep }),
        ...(e.sleepReason !== undefined && { sleepReason: e.sleepReason }),
        ...(e.blockedCount !== undefined && { blockedCount: e.blockedCount }),
        ...(e.isPrivate !== undefined && { isPrivate: e.isPrivate }),
      });
    });
    const offSleep = window.bridge.onTabSleepStateChanged((e) => {
      if (e.windowId !== window.bridge.windowId) return;
      useBrowserStore.getState().updateTab(e.tabId, {
        asleep: e.asleep,
        sleepReason: e.asleep ? e.reason : undefined,
      });
    });
    const offNav = window.bridge.onNavState((e) => {
      if (e.windowId !== window.bridge.windowId) return;
      const store = useBrowserStore.getState();
      const currentTab = store.tabs.find((t) => t.id === e.tabId);
      
      store.updateTab(e.tabId, {
        url: e.url,
        canGoBack: e.canGoBack,
        canGoForward: e.canGoForward,
        certificate: e.certificate,
      });

      if (e.url && !e.url.startsWith('chrome://') && e.url !== 'about:blank') {
        try {
          const newDomain = new URL(e.url).hostname.replace(/^www\./i, '');
          const targetGroup = store.tabGroups.find(
            (g) => g.title.toLowerCase() === newDomain.toLowerCase()
          );
          if (targetGroup && currentTab && currentTab.groupId !== targetGroup.id) {
            store.assignTabToGroup(e.tabId, targetGroup.id);
          }
        } catch (err) {
          console.warn('Failed to parse URL for auto-grouping:', err);
        }
      }
    });
    const offDl = window.bridge.onDownloadProgress((e) => {
      useDownloadsStore.getState().applyEvent(e);
    });
    const offWin = window.bridge.onWindowStateChanged((e) => {
      useBrowserStore.getState().setWindowState(e);
    });
    const offNew = window.bridge.onNewTabRequested(async (url) => {
      try {
        const id = crypto.randomUUID();
        useBrowserStore.getState().addTab({
          id,
          windowId: window.bridge.windowId,
          url: url || 'chrome://newtab',
          title: 'Loading...',
          favicon: null,
          loading: true,
          canGoBack: false,
          canGoForward: false,
          zoomFactor: 1,
          isInternal: !url || /^chrome:\/\//i.test(url),
          isPrivate: window.bridge.isIncognito,
          blockedCount: 0,
        });
        useBrowserStore.getState().setActiveTab(id);
        await window.bridge.createTab({ id, url, windowId: window.bridge.windowId });
      } catch (err) {
        console.error('onNewTabRequested failed:', err);
      }
    });
    const offPasswordsPrompt = window.bridge.onPasswordsPromptSave((prompt) => {
      usePasswordStore.setState({ prompt, promptVisible: true });
    });
    const offPasskeySavePrompt = window.bridge.onPasskeyPromptSave((prompt) => {
      usePasskeyStore.setState({ prompt, promptVisible: true });
    });
    const offPasskeySelectPrompt = window.bridge.onPasskeyPromptSelect((prompt) => {
      usePasskeyStore.setState({ selectPrompt: prompt, selectPromptVisible: true });
    });
    const offAddressSavePrompt = window.bridge.onAutofillPromptSaveAddress((prompt) => {
      useAutofillStore.setState({ addressPrompt: prompt, addressPromptVisible: true });
    });
    const offPaymentSavePrompt = window.bridge.onAutofillPromptSavePayment((prompt) => {
      useAutofillStore.setState({ paymentPrompt: prompt, paymentPromptVisible: true });
    });

    const offPwaPrompt = window.bridge.onShowPwaInstallPrompt((e) => {
      setPwaPromptData(e);
      setPwaPromptVisible(true);
    });
    
    const offScreenShare = window.bridge.onScreenShareRequest((data) => {
      setScreenShareRequest(data);
    });

    return () => {
      offTab();
      offSleep();
      offNav();
      offDl();
      offWin();
      offNew();
      offPasswordsPrompt();
      offPasskeySavePrompt();
      offPasskeySelectPrompt();
      offAddressSavePrompt();
      offPaymentSavePrompt();
      offPwaPrompt();
      offScreenShare();
    };
  }, [isPopupWindow]);

  if (bootError) {
    return (
      <TooltipProvider>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#1a1a1a', color: '#e5e5e5', fontFamily: 'system-ui, sans-serif' }}>
          <div style={{ textAlign: 'center', padding: '2rem', maxWidth: '420px' }}>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.5rem' }}>Failed to start</h1>
            <p style={{ fontSize: '0.875rem', color: '#a1a1a1', marginBottom: '1rem' }}>{bootError}</p>
            <button
              style={{ padding: '0.5rem 1.25rem', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.875rem' }}
              onClick={() => { setBootError(null); window.location.reload(); }}
            >
              Retry
            </button>
          </div>
        </div>
      </TooltipProvider>
    );
  }

  if (isTaskManager) {
    return (
      <TooltipProvider>
        <TaskManagerView />
      </TooltipProvider>
    );
  }

  if (isMemoryPopup) {
    return (
      <TooltipProvider>
        <div className="h-screen w-screen overflow-hidden bg-transparent">
          <MemoryPopoverView />
        </div>
      </TooltipProvider>
    );
  }

  if (isToolbarPopup) {
    return (
      <TooltipProvider>
        <div className="h-screen w-screen overflow-hidden bg-transparent">
          {toolbarPopupName === 'media' && <MediaPopoverWindow />}
          {toolbarPopupName === 'browser-menu' && <BrowserMenuWindow />}
          {toolbarPopupName === 'memory' && <MemoryPopoverView />}
          {toolbarPopupName === 'profile' && <ProfilePopoverWindow />}
          {toolbarPopupName === 'extensions' && <ExtensionsPopoverView />}
          {toolbarPopupName === 'downloads' && <DownloadsPopoverWindow />}
        </div>
      </TooltipProvider>
    );
  }

  // Safety guard: if the preload script failed to expose window.bridge (e.g.,
  // due to a top-level crash before contextBridge.exposeInMainWorld ran), the
  // renderer would crash with "Cannot read properties of undefined (reading
  // 'isPwa')". Show a recovery screen instead of a blank black page.
  if (!window.bridge) {
    return (
      <TooltipProvider>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#1a1a1a', color: '#e5e5e5', fontFamily: 'system-ui, sans-serif' }}>
          <div style={{ textAlign: 'center', padding: '2rem', maxWidth: '420px' }}>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.5rem' }}>
              Bridge initialization failed
            </h1>
            <p style={{ fontSize: '0.875rem', color: '#a1a1a1', marginBottom: '1rem' }}>
              The preload script did not load correctly. Please restart the browser.
            </p>
            <button
              style={{ padding: '0.5rem 1.25rem', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.875rem' }}
              onClick={() => window.location.reload()}
            >
              Retry
            </button>
          </div>
        </div>
      </TooltipProvider>
    );
  }

  if (window.bridge.isPwa) {
    return (
      <TooltipProvider>
        <div className="h-screen w-screen overflow-hidden bg-surface" />
      </TooltipProvider>
    );
  }

  if (!isSettingsLoaded) return null;

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'user' : 'never'}>
    <TooltipProvider>
      <div className="app h-screen w-screen overflow-hidden bg-surface text-text-primary">
        <ErrorBoundary>
          <BrowserShell />
        </ErrorBoundary>
      </div>
      <PwaInstallModal
        open={pwaPromptVisible}
        onClose={() => setPwaPromptVisible(false)}
        tabUrl={pwaPromptData.url}
        tabTitle={pwaPromptData.title}
        tabFavicon={pwaPromptData.favicon}
      />
      {screenShareRequest && (
        <ScreenSharePickerModal
          requestId={screenShareRequest.requestId}
          url={screenShareRequest.url}
          onClose={() => setScreenShareRequest(null)}
        />
      )}
      <DeviceChooserModal />
      {isTaskManager && <TaskManagerView />}
    </TooltipProvider>
    </MotionConfig>
  );
}
