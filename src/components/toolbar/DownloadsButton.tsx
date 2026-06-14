import { useEffect, useRef } from 'react';
import { Download } from 'lucide-react';
import { useDownloadsStore } from '@/stores/downloadsStore';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';
import {
  toggleToolbarPopup,
  useToolbarPopupOpenState,
  makeToolbarPopupHandler,
} from '@/lib/toolbarPopup';
import { cn } from '@/lib/cn';

const POPUP_WIDTH = 320;
const POPUP_HEIGHT = 440;

export function DownloadsButton() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const downloads = useDownloadsStore((s) => s.downloads);
  const refresh = useDownloadsStore((s) => s.refresh);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const hasInProgress = downloads.some((d) => d.state === 'in_progress');
  const { open, lastClosedAt } = useToolbarPopupOpenState('downloads');

  const onClick = makeToolbarPopupHandler({
    name: 'downloads',
    triggerRef: buttonRef,
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    lastClosedAt,
  });

  return (
    <Tooltip content="Downloads" shortcut="Ctrl+J">
      <IconButton
        ref={buttonRef}
        onClick={onClick}
        aria-label="Downloads"
        aria-expanded={open}
        active={open}
        className="relative"
      >
        <Download size={15} strokeWidth={2} />
        {hasInProgress && (
          <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-400 opacity-75"></span>
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-500"></span>
          </span>
        )}
      </IconButton>
    </Tooltip>
  );
}
