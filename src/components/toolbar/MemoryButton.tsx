/**
 * Memory indicator surface in the toolbar.
 *
 * The popup itself is rendered in a separate transparent BrowserWindow
 * (see {@link MemoryPopoverView}) spawned by popup-window-manager. This
 * stops the BrowserView from being clipped to make room for the popup —
 * the previous behavior where the page would visibly shrink whenever the
 * user clicked any toolbar dropdown.
 *
 * The trigger button itself is always-mounted and uses {@link useMemoryTier}
 * to subscribe to onMemoryStats but only forces a re-render when the tier
 * (low / medium / high) flips — typically a handful of times per session.
 */

import { useEffect, useRef, useState } from 'react';
import { MemoryStick } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';
import {
  toggleToolbarPopup,
  useToolbarPopupOpenState,
} from '@/lib/toolbarPopup';
import { cn } from '@/lib/cn';

type MemoryTier = 'low' | 'medium' | 'high';

function memoryTier(mb: number): MemoryTier {
  if (mb < 600) return 'low';
  if (mb < 1500) return 'medium';
  return 'high';
}

const tierIconStyles: Record<MemoryTier, string> = {
  low: '',
  medium: 'text-amber-500 dark:text-amber-400',
  high: 'text-red-500 dark:text-red-400',
};

const POPUP_WIDTH = 304;
const POPUP_HEIGHT = 380;

function useMemoryTier(): MemoryTier | null {
  const [tier, setTier] = useState<MemoryTier | null>(null);
  useEffect(() => {
    return window.bridge.onMemoryStats((stats) => {
      const next = memoryTier(stats.totalMB);
      setTier((prev) => (prev === next ? prev : next));
    });
  }, []);
  return tier;
}

export function MemoryButton() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tier = useMemoryTier();
  const tabs = useBrowserStore((s) => s.tabs);
  const { open, lastClosedAt } = useToolbarPopupOpenState('memory');

  const handleClick = () => {
    if (Date.now() - lastClosedAt < 200) return;
    // Pass a tabId → display-title map so the popup can label rows.
    const tabsData: Record<string, string> = {};
    for (const t of tabs) tabsData[t.id] = t.title || t.url || '';
    toggleToolbarPopup({
      name: 'memory',
      triggerRef: buttonRef,
      width: POPUP_WIDTH,
      height: POPUP_HEIGHT,
      extras: { tabs: JSON.stringify(tabsData) },
    });
  };

  return (
    <Tooltip content="Memory usage" side="bottom">
      <IconButton
        ref={buttonRef}
        onClick={handleClick}
        aria-label="Memory usage"
        aria-expanded={open}
        active={open}
        className={cn(!open && tier && tierIconStyles[tier])}
      >
        <MemoryStick size={15} strokeWidth={2} />
      </IconButton>
    </Tooltip>
  );
}
