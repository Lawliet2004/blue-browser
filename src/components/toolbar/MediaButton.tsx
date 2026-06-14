/**
 * Media controls trigger button.
 *
 * The actual popup UI lives in {@link MediaPopoverWindow} and runs in a
 * separate transparent BrowserWindow spawned by popup-window-manager. This
 * is so the popup can FLOAT OVER the active tab's web page — a regular
 * React dropdown can't, because Electron renders BrowserView (web pages) on
 * top of the renderer's HTML.
 */

import { useEffect, useRef } from 'react';
import { ListMusic } from 'lucide-react';
import { useMediaStore } from '@/stores/mediaStore';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';
import {
  toggleToolbarPopup,
  useToolbarPopupOpenState,
  makeToolbarPopupHandler,
} from '@/lib/toolbarPopup';
import { cn } from '@/lib/cn';

const POPUP_WIDTH = 400;
const POPUP_HEIGHT = 240;

export function MediaButton() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const update = useMediaStore((s) => s.update);
  const clear = useMediaStore((s) => s.clear);
  const current = useMediaStore((s) => s.current);
  const optimisticPlaying = useMediaStore((s) => s.optimisticPlaying);

  // Subscribe in the main shell too so the toolbar icon can highlight
  // when something is playing.
  useEffect(() => {
    let mounted = true;
    window.bridge.getCurrentMediaState().then((state) => {
      if (!mounted) return;
      if (state) update(state);
      else clear();
    }).catch((err) => console.warn('Failed to get media state:', err));

    const off = window.bridge.onMediaStateChanged((e) => {
      const useful = e.playing || !!e.metadata?.title || !!e.metadata?.artworkUrl || !!e.position;
      if (useful) update(e);
      else clear();
    });
    return () => {
      mounted = false;
      off();
    };
  }, [update, clear]);

  const playing = optimisticPlaying ?? current?.playing ?? false;
  const hasMedia = !!(
    current && (current.metadata?.title || current.playing || current.position)
  );

  const { open, lastClosedAt } = useToolbarPopupOpenState('media');

  // When the user clicks the button: toggle the popup window. We update our
  // local "open" state optimistically so the icon's `active` style flips
  // immediately; the real source of truth is the close-event from main.
  const onClick = makeToolbarPopupHandler({
    name: 'media',
    triggerRef: buttonRef,
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    lastClosedAt,
  });

  return (
    <Tooltip
      content={
        hasMedia
          ? `${playing ? 'Playing' : 'Paused'}: ${current?.metadata?.title || current?.tabTitle || ''}`
          : 'Control media'
      }
      side="bottom"
    >
      <IconButton
        ref={buttonRef}
        onClick={() => {
          // Click handling: if popup currently open, close; else open. The
          // popup window blurs on click outside (which closes it), so a
          // SECOND click on this button would normally re-open it; the
          // makeToolbarPopupHandler debounce prevents that.
          onClick();
        }}
        aria-label="Media controls"
        aria-expanded={open}
        active={open}
        className={cn(playing && !open && 'text-accent-500')}
      >
        <ListMusic size={15} strokeWidth={2} />
      </IconButton>
    </Tooltip>
  );
}

// Re-export for callers that previously imported the trigger-only API. The
// inline panel was removed; toggleToolbarPopup is now the canonical entry.
export { toggleToolbarPopup };
