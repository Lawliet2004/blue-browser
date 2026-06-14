import { useEffect } from 'react';
import { useBrowserStore } from '@/stores/browserStore';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useShortcutStore } from '@/stores/shortcutStore';
import { resolveInputClient } from '@/lib/resolveInput';
import { isInternalUrl } from '@/lib/url';

function parseShortcut(binding: string) {
  if (!binding) return null;
  const parts = binding.split('+');
  return {
    ctrl: parts.includes('Ctrl'),
    shift: parts.includes('Shift'),
    alt: parts.includes('Alt'),
    key: parts[parts.length - 1].toLowerCase(),
  };
}

/**
 * Globally-registered keyboard shortcuts.
 * Supports configurable keybindings via shortcutStore.
 */
export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;
      const alt = e.altKey;
      const key = e.key.toLowerCase();

      const { tabs, activeTabId, removeTab } = useBrowserStore.getState();
      const activeTab = tabs.find((t) => t.id === activeTabId);
      const shortcuts = useShortcutStore.getState().shortcuts;

      const getAction = () => {
        for (const s of shortcuts) {
          const p = parseShortcut(s.key);
          if (!p) continue;
          if (p.ctrl === ctrl && p.shift === shift && p.alt === alt && p.key === key) {
            return s.action;
          }
        }
        return null;
      };

      const action = getAction();

      // Ctrl+K — Zen Command Palette
      if (ctrl && key === 'k' && !shift && !alt) {
        e.preventDefault();
        useBrowserStore.getState().setCommandPaletteOpen(true);
        return;
      }

      // Shift+Escape → open Task Manager (checked before plain Escape)
      if (key === 'escape' && shift) {
        e.preventDefault();
        window.bridge.openTaskManager();
        return;
      }

      // Handle standard hardcoded escape behavior
      if (key === 'escape') {
        const { findBarOpen, setFindBarOpen } = useBrowserStore.getState();
        if (findBarOpen) {
          setFindBarOpen(false);
          if (activeTab) window.bridge.stopFindInPage(activeTab.id);
          return;
        }
        if (inEditable) {
           (target as HTMLElement).blur();
           return;
        }
        if (activeTab?.loading) {
            window.bridge.stop(activeTab.id);
            return;
        }
      }

      // F7 (toggle caret browsing)
      if (key === 'f7') {
        e.preventDefault();
        const current = await window.bridge.getCaretBrowsing();
        await window.bridge.setCaretBrowsing(!current);
        // We could show a toast here too
        return;
      }

      // Alt+Left / Alt+Right (go-back / go-forward)
      if (alt && key === 'arrowleft') {
        e.preventDefault();
        if (activeTab) window.bridge.goBack(activeTab.id);
        return;
      }
      if (alt && key === 'arrowright') {
        e.preventDefault();
        if (activeTab) window.bridge.goForward(activeTab.id);
        return;
      }

      // Ctrl+= / Ctrl+- / Ctrl+0 (zoom-in / zoom-out / zoom-reset)
      if (ctrl && key === '=') {
        e.preventDefault();
        if (activeTab) {
          const newFactor = Math.min(5, (activeTab.zoomFactor ?? 1) + 0.1);
          window.bridge.setZoom({ tabId: activeTab.id, factor: newFactor, windowId: window.bridge.windowId });
          useBrowserStore.getState().updateTab(activeTab.id, { zoomFactor: newFactor });
        }
        return;
      }
      if (ctrl && key === '-') {
        e.preventDefault();
        if (activeTab) {
          const newFactor = Math.max(0.25, (activeTab.zoomFactor ?? 1) - 0.1);
          window.bridge.setZoom({ tabId: activeTab.id, factor: newFactor, windowId: window.bridge.windowId });
          useBrowserStore.getState().updateTab(activeTab.id, { zoomFactor: newFactor });
        }
        return;
      }
      if (ctrl && key === '0') {
        e.preventDefault();
        if (activeTab) {
          window.bridge.setZoom({ tabId: activeTab.id, factor: 1.0, windowId: window.bridge.windowId });
          useBrowserStore.getState().updateTab(activeTab.id, { zoomFactor: 1.0 });
        }
        return;
      }

      // Ctrl+P (print active tab)
      if (ctrl && key === 'p') {
        e.preventDefault();
        if (activeTab) window.bridge.print(activeTab.id);
        return;
      }

      // Ctrl+U (view source)
      if (ctrl && key === 'u') {
        e.preventDefault();
        if (activeTab && !activeTab.isInternal) {
          const srcUrl = `chrome://view-source/?url=${encodeURIComponent(activeTab.url)}&targetTabId=${activeTab.id}`;
          window.bridge.createTab({ url: srcUrl, windowId: window.bridge.windowId }).then((r) => {
            useBrowserStore.getState().addTab({
              id: r.tabId, windowId: window.bridge.windowId, url: srcUrl, title: `Source of ${activeTab.title || activeTab.url}`, favicon: null,
              loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: true,
            });
            useBrowserStore.getState().setActiveTab(r.tabId);
          }).catch((err) => console.error('Failed to create tab:', err));
        }
        return;
      }

      // Ctrl+L (focus omnibox)
      if (ctrl && key === 'l') {
        e.preventDefault();
        document.getElementById('omnibox-input')?.focus();
        return;
      }

      // Ctrl+` (open terminal)
      if (ctrl && key === '`') {
        e.preventDefault();
        window.bridge.createTab({ url: 'chrome://terminal', windowId: window.bridge.windowId }).then((r) => {
          useBrowserStore.getState().addTab({
            id: r.tabId, windowId: window.bridge.windowId, url: 'chrome://terminal', title: 'Terminal', favicon: null,
            loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: true,
          });
          useBrowserStore.getState().setActiveTab(r.tabId);
        }).catch((err) => console.error('Failed to create tab:', err));
        return;
      }

      // Ctrl+J (navigates to downloads)
      if (ctrl && key === 'j') {
        e.preventDefault();
        if (activeTab) {
          window.bridge.navigate({ tabId: activeTab.id, url: 'chrome://downloads', windowId: window.bridge.windowId });
          useBrowserStore.getState().updateTab(activeTab.id, { url: 'chrome://downloads', isInternal: true });
        }
        return;
      }

      // Ctrl+, (opens settings)
      if (ctrl && key === ',') {
        e.preventDefault();
        if (activeTab) {
          window.bridge.navigate({ tabId: activeTab.id, url: 'chrome://settings', windowId: window.bridge.windowId });
          useBrowserStore.getState().updateTab(activeTab.id, { url: 'chrome://settings', isInternal: true });
        }
        return;
      }

      if (!action) {
          // F5 reload fallback
          if (key === 'f5') {
            e.preventDefault();
            if (activeTab) window.bridge.reload(activeTab.id);
            return;
          }

          // Ctrl+Tab and Ctrl+Shift+Tab switch fallback
          if (ctrl && key === 'tab') {
            e.preventDefault();
            if (tabs.length > 0) {
              const idx = tabs.findIndex((t) => t.id === activeTabId);
              const nextIdx = shift
                ? (idx - 1 + tabs.length) % tabs.length
                : (idx + 1) % tabs.length;
              const target = tabs[nextIdx];
              if (target) {
                useBrowserStore.getState().setActiveTab(target.id);
                window.bridge.switchTab(target.id);
              }
            }
            return;
          }

          // Fallback for number switching and devtools which are hard to map generically without a lot of entries
          if (ctrl && !shift && /^[1-9]$/.test(key)) {
            e.preventDefault();
            const idx = key === '9' ? tabs.length - 1 : Number(key) - 1;
            const target = tabs[idx];
            if (target) {
              useBrowserStore.getState().setActiveTab(target.id);
              window.bridge.switchTab(target.id);
            }
            return;
          }
          if (ctrl && shift && (key === 'i' || key === 'j') && activeTab) {
            e.preventDefault();
            window.bridge.openDevTools(activeTab.id);
            return;
          }
          return;
      }


      e.preventDefault();

      switch (action) {
        case 'tab-new': {
          const r = await window.bridge.createTab({ url: 'chrome://newtab', windowId: window.bridge.windowId });
          useBrowserStore.getState().addTab({
            id: r.tabId, windowId: window.bridge.windowId, url: 'chrome://newtab', title: 'New Tab', favicon: null,
            loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: true,
          });
          useBrowserStore.getState().setActiveTab(r.tabId);
          break;
        }
        case 'tab-close': {
          if (activeTab) {
            const wasActive = useBrowserStore.getState().activeTabId === activeTab.id;
            removeTab(activeTab.id);
            window.bridge.closeTab(activeTab.id);
            if (wasActive) {
              const next = useBrowserStore.getState().activeTabId;
              if (next) window.bridge.switchTab(next);
            }
          }
          break;
        }
        case 'tab-restore': {
          const r = await window.bridge.restoreClosedTab();
          if (r) {
            useBrowserStore.getState().addTab({
              id: r.tabId, windowId: window.bridge.windowId, url: r.url, title: r.title, favicon: r.favicon ?? null,
              loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: isInternalUrl(r.url),
              isPrivate: window.bridge.isIncognito, blockedCount: 0,
            });
            useBrowserStore.getState().setActiveTab(r.tabId);
          }
          break;
        }
        case 'reload':
          if (activeTab) window.bridge.reload(activeTab.id);
          break;
        case 'hard-reload':
          if (activeTab) window.bridge.hardReload(activeTab.id);
          break;
        case 'history-show':
          if (activeTab) {
            window.bridge.navigate({ tabId: activeTab.id, url: 'chrome://history', windowId: window.bridge.windowId });
            useBrowserStore.getState().updateTab(activeTab.id, { url: 'chrome://history', isInternal: true });
          }
          break;
        case 'find-in-page':
          if (activeTab && !activeTab.isInternal) {
            useBrowserStore.getState().setFindBarOpen(true);
          }
          break;
        case 'bookmarks-toggle':
          const show = useSettingsStore.getState().settings.showBookmarksBar;
          useSettingsStore.getState().set('showBookmarksBar', !show);
          break;
        case 'sidebar-toggle':
          const collapsed = useSettingsStore.getState().settings.sidebarCollapsed;
          useSettingsStore.getState().set('sidebarCollapsed', !collapsed);
          break;
        case 'window-new':
          window.bridge.requestNewWindow();
          break;
        case 'window-incognito':
          window.bridge.newIncognitoWindow();
          break;
      }
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

// Re-export so other files can use the same input resolution
export { resolveInputClient };
