/**
 * Three-dot "browser menu" trigger button.
 *
 * The menu UI itself runs in a separate transparent BrowserWindow (see
 * {@link BrowserMenuWindow}). That's the only way to render a dropdown ON
 * TOP of the active tab's web content — Electron's BrowserView always sits
 * above the renderer's HTML, so the previous in-renderer dropdown had to
 * shrink the BrowserView (jarring "page jumps when you click the menu"
 * behavior). Spawning a tiny transparent child window avoids that entirely.
 */

import { useRef } from 'react';
import { MoreVertical } from 'lucide-react';
import { useActiveTab } from '@/hooks/useActiveTab';
import { useSettingsStore } from '@/stores/settingsStore';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';
import {
  toggleToolbarPopup,
  useToolbarPopupOpenState,
} from '@/lib/toolbarPopup';

import { BROWSER_MENU_HEIGHT, BROWSER_MENU_WIDTH } from '@/lib/constants/layout';


export function BrowserMenu() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const activeTab = useActiveTab();
  const settings = useSettingsStore((s) => s.settings);
  const { open, lastClosedAt } = useToolbarPopupOpenState('browser-menu');

  const handleClick = () => {
    if (Date.now() - lastClosedAt < 200) return;
    toggleToolbarPopup({
      name: 'browser-menu',
      triggerRef: buttonRef,
      width: BROWSER_MENU_WIDTH,
      height: BROWSER_MENU_HEIGHT,
      // Snapshot data the popup needs at open time. The menu doesn't need
      // live updates — it's short-lived and any actions that change state
      // (zoom, theme) flow back through bridge calls + IPC events.
      extras: {
        activeTabId: activeTab?.id || '',
        activeTabUrl: activeTab?.url || '',
        activeTabTitle: activeTab?.title || '',
        activeTabFavicon: activeTab?.favicon || '',
        activeTabIsInternal: activeTab?.isInternal ? '1' : '0',
        activeTabZoomFactor: String(activeTab?.zoomFactor ?? 1),
        theme: settings.theme,
        platform: window.bridge.platform,
      },
    });
  };

  return (
    <Tooltip content="Customize and control" shortcut="Alt+F">
      <IconButton ref={buttonRef} onClick={handleClick} aria-label="Menu" active={open}>
        <MoreVertical size={16} strokeWidth={2} />
      </IconButton>
    </Tooltip>
  );
}
