import { Plus } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { Tooltip } from '@/components/shared/Tooltip';

export function NewTabButton() {
  const onClick = async () => {
    const id = crypto.randomUUID();
    useBrowserStore.getState().addTab({
      id, windowId: window.bridge.windowId, url: 'chrome://newtab', title: 'New Tab', favicon: null,
      loading: false, canGoBack: false, canGoForward: false, zoomFactor: 1, isInternal: true,
    });
    useBrowserStore.getState().setActiveTab(id);
    await window.bridge.createTab({ id, url: 'chrome://newtab', windowId: window.bridge.windowId });
  };

  return (
    <Tooltip content="New tab" shortcut="Ctrl+T">
      <button
        onClick={onClick}
        aria-label="New tab"
        className="flex-none ml-1 h-6 w-6 rounded-full no-drag
          inline-flex items-center justify-center
          text-text-secondary hover:bg-black/5 dark:hover:bg-white/10 hover:text-text-primary
          transition-colors duration-150 ease-smooth"
      >
        <Plus size={14} strokeWidth={2} />
      </button>
    </Tooltip>
  );
}
