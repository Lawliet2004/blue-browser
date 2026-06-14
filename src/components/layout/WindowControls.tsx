import { useEffect, useState } from 'react';
import { Minus, Square, X, Copy } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * Custom Windows-style window controls (min/max/close).
 * On macOS the system traffic lights are used (titleBarStyle: hiddenInset),
 * so we hide our controls there and just leave drag region.
 */
export function WindowControls() {
  const [isMaximized, setIsMaximized] = useState(false);
  const [platform, setPlatform] = useState<NodeJS.Platform>('win32');

  useEffect(() => {
    let mounted = true;
    setPlatform(window.bridge.platform);
    window.bridge.windowIsMaximized().then((value) => {
      if (mounted) setIsMaximized(value);
    }).catch((err) => console.warn('Failed to get maximized state:', err));
    const off = window.bridge.onWindowStateChanged((e) => setIsMaximized(e.isMaximized));
    return () => {
      mounted = false;
      off();
    };
  }, []);

  const handleClose = () => {
    const tabs = useBrowserStore.getState().tabs;
    const confirmClose = useSettingsStore.getState().settings.confirmCloseMultipleTabs;
    if (confirmClose && tabs.length > 1) {
      if (confirm(`Close all tabs? You are about to close ${tabs.length} tabs.`)) {
        window.bridge.windowClose();
      }
    } else {
      window.bridge.windowClose();
    }
  };

  if (platform === 'darwin') {
    // macOS shows native traffic lights; just provide drag region spacer
    return <div className="w-20 drag flex-none" />;
  }

  return (
    <div className="flex h-full items-stretch flex-none no-drag">
      <ControlButton onClick={() => window.bridge.windowMinimize()} aria-label="Minimize">
        <Minus size={14} strokeWidth={2} />
      </ControlButton>
      <ControlButton onClick={() => window.bridge.windowMaximize()} aria-label="Maximize">
        {isMaximized ? <Copy size={12} strokeWidth={2} /> : <Square size={12} strokeWidth={2} />}
      </ControlButton>
      <ControlButton onClick={handleClose} aria-label="Close" danger>
        <X size={14} strokeWidth={2.2} />
      </ControlButton>
    </div>
  );
}

function ControlButton({
  onClick,
  children,
  danger,
  ...rest
}: {
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
  'aria-label': string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'h-full w-10 inline-flex items-center justify-center transition-colors duration-100',
        'text-text-secondary hover:text-text-primary',
        'hover:bg-black/[0.06] dark:hover:bg-white/[0.08]',
        'no-drag',
        danger && 'hover:bg-red-500 hover:!text-white',
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
