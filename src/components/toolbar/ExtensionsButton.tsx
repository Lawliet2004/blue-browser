import { useRef } from 'react';
import { Puzzle } from 'lucide-react';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';
import {
  toggleToolbarPopup,
  useToolbarPopupOpenState,
} from '@/lib/toolbarPopup';

const EXTENSIONS_POPUP_WIDTH = 340;
const EXTENSIONS_POPUP_HEIGHT = 480;

export function ExtensionsButton() {
  const btnRef = useRef<HTMLButtonElement>(null);
  const { open, lastClosedAt } = useToolbarPopupOpenState('extensions');

  const handleClick = () => {
    if (Date.now() - lastClosedAt < 200) return;
    toggleToolbarPopup({
      name: 'extensions',
      triggerRef: btnRef,
      width: EXTENSIONS_POPUP_WIDTH,
      height: EXTENSIONS_POPUP_HEIGHT,
    });
  };

  return (
    <Tooltip content="Extensions">
      <IconButton
        ref={btnRef}
        onClick={handleClick}
        aria-label="Extensions"
        active={open}
        id="extensions-btn"
      >
        <Puzzle size={15} strokeWidth={2} />
      </IconButton>
    </Tooltip>
  );
}
