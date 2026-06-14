import { memo } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, X, Home, PanelLeft } from 'lucide-react';
import { useActiveTab } from '@/hooks/useActiveTab';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';
import { isInternalUrl } from '@/lib/url';

export const NavButtons = memo(function NavButtons() {
  const activeTab = useActiveTab();
  const showHomeButton = useSettingsStore((s) => s.settings.showHomeButton);
  const homepage = useSettingsStore((s) => s.settings.homepage);
  const tabLayout = useSettingsStore((s) => s.settings.tabLayout);
  const sidebarCollapsed = useSettingsStore((s) => s.settings.sidebarCollapsed);
  const setSetting = useSettingsStore((s) => s.set);

  if (!activeTab) {
    return <div className="flex items-center gap-1 flex-none" />;
  }

  const handleReload = () => {
    if (activeTab.loading) {
      window.bridge.stop(activeTab.id);
    } else {
      window.bridge.reload(activeTab.id);
    }
  };

  const handleHome = () => {
    const isInternal = isInternalUrl(homepage);
    useBrowserStore.getState().updateTab(activeTab.id, {
      url: homepage,
      isInternal,
      loading: !isInternal,
    });
    window.bridge.navigate({ tabId: activeTab.id, url: homepage, windowId: window.bridge.windowId });
  };

  return (
    <div className="flex items-center gap-1 flex-none">
      {tabLayout !== 'vertical' && (
        <Tooltip content={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} shortcut="Ctrl+B">
          <IconButton
            onClick={() => setSetting('sidebarCollapsed', !sidebarCollapsed)}
            active={!sidebarCollapsed}
            aria-label="Toggle sidebar"
            className="rounded-lg"
          >
            <PanelLeft size={16} strokeWidth={2} />
          </IconButton>
        </Tooltip>
      )}

      <Tooltip content="Click to go back" shortcut="Alt+←">
        <IconButton
          onClick={() => window.bridge.goBack(activeTab.id)}
          disabled={!activeTab.canGoBack}
          aria-label="Back"
        >
          <ArrowLeft size={16} strokeWidth={2} />
        </IconButton>
      </Tooltip>

      <Tooltip content="Click to go forward" shortcut="Alt+→">
        <IconButton
          onClick={() => window.bridge.goForward(activeTab.id)}
          disabled={!activeTab.canGoForward}
          aria-label="Forward"
        >
          <ArrowRight size={16} strokeWidth={2} />
        </IconButton>
      </Tooltip>

      <Tooltip
        content={activeTab.loading ? 'Stop' : 'Reload'}
        shortcut={activeTab.loading ? 'Esc' : 'Ctrl+R'}
      >
        <IconButton onClick={handleReload} aria-label={activeTab.loading ? 'Stop' : 'Reload'}>
          {activeTab.loading ? <X size={15} strokeWidth={2.2} /> : <RotateCw size={14} strokeWidth={2} />}
        </IconButton>
      </Tooltip>

      {showHomeButton && (
        <Tooltip content="Open homepage">
          <IconButton onClick={handleHome} aria-label="Home">
            <Home size={15} strokeWidth={2} />
          </IconButton>
        </Tooltip>
      )}
    </div>
  );
});
