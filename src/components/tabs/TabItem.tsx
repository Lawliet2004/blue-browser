import { memo, useState, useRef, useEffect } from 'react';
import { X, Volume2, VolumeX, Moon } from 'lucide-react';
import type { Tab } from '@shared/tab-types';
import { Favicon } from '@/components/shared/Favicon';
import { Spinner } from '@/components/shared/Spinner';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';
import { TabPreview } from './TabPreview';

interface TabItemProps {
  tab: Tab;
  isActive: boolean;
  isSelected?: boolean;
  onActivate: (id: string, e: React.MouseEvent) => void;
  onClose: (id: string) => void;
  onContextMenu: (e: React.MouseEvent, id: string) => void;
}

function tabItemPropsEqual(prev: TabItemProps, next: TabItemProps) {
  return prev.tab.id === next.tab.id
    && prev.tab.url === next.tab.url
    && prev.tab.title === next.tab.title
    && prev.tab.favicon === next.tab.favicon
    && prev.tab.loading === next.tab.loading
    && prev.tab.muted === next.tab.muted
    && prev.tab.audible === next.tab.audible
    && prev.tab.asleep === next.tab.asleep
    && prev.tab.groupId === next.tab.groupId
    && prev.isActive === next.isActive
    && prev.isSelected === next.isSelected;
}

export const TabItem = memo(function TabItem({
  tab,
  isActive,
  isSelected,
  onActivate,
  onClose,
  onContextMenu,
}: TabItemProps) {
  const group = useBrowserStore((s) => s.tabGroups.find((g) => g.id === tab.groupId));
  const title = tab.title || (tab.isInternal ? 'New Tab' : tab.url);
  const isAsleep = !!tab.asleep;
  const [showPreview, setShowPreview] = useState(false);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnter = () => {
    const showTabPreviewsOnHover = useSettingsStore.getState().settings.showTabPreviewsOnHover;
    if (!showTabPreviewsOnHover) return;

    hoverTimeoutRef.current = setTimeout(() => {
      setShowPreview(true);
    }, 600);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setShowPreview(false);
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const tabRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isActive) {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.getAttribute('role') === 'tab' || activeEl.closest('[role="tablist"]'))
      ) {
        tabRef.current?.focus();
      }
    }
  }, [isActive]);

  return (
    <div
      ref={tabRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseDown={(e) => {
        // Middle-click closes
        if (e.button === 1) {
          e.preventDefault();
          onClose(tab.id);
        }
      }}
      onClick={(e) => onActivate(tab.id, e)}
      onContextMenu={(e) => onContextMenu(e, tab.id)}
      className={cn(
        'group relative h-7 mx-0.5 px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset',
        'flex items-center gap-1.5 cursor-default no-drag',
        'rounded-t-md transition-colors duration-150 ease-smooth',
        isActive
          ? 'bg-surface text-text-primary shadow-tab-active z-10'
          : isSelected
            ? 'bg-accent-500/8 text-text-primary'
            : 'text-text-secondary hover:bg-black/5 dark:hover:bg-white/5',
      )}
      style={{ width: '100%' }}
      title={title}
      role="tab"
      aria-selected={isActive}
      tabIndex={isActive ? 0 : -1}
      data-tab-id={tab.id}
    >
      {/* Group accent indicator */}
      {group && (
        <div 
          className="absolute bottom-0 left-0 right-0 h-[3px] rounded-t-[1px]"
          style={{ backgroundColor: group.color }}
        />
      )}

      {/* Loading spinner or favicon */}
      <div className={cn('flex-none', isAsleep && 'opacity-50 grayscale')}>
        {tab.loading ? (
          <Spinner size={12} className="text-accent-500" />
        ) : (
          <Favicon url={tab.url} src={tab.favicon} size={14} />
        )}
      </div>

      {/* Title */}
      <span
        className={cn(
          'flex-1 truncate text-[11px] font-medium',
          'transition-colors duration-150',
          isAsleep
            ? 'text-text-muted italic'
            : isActive
            ? 'text-text-primary'
            : 'text-text-secondary',
        )}
      >
        {title}
      </span>

      {/* Asleep indicator */}
      {isAsleep && (
        <span className="flex-none text-text-muted" title="Tab asleep">
          <Moon size={11} strokeWidth={2} />
        </span>
      )}

      {/* Audible indicator */}
      {tab.audible && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            window.bridge.setTabMuted(tab.id, !tab.muted);
          }}
          className={cn(
            'flex-none text-text-muted hover:text-text-primary transition-colors',
            tab.muted && 'opacity-100',
          )}
          aria-label={tab.muted ? 'Unmute tab' : 'Mute tab'}
        >
          {tab.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
        </button>
      )}

      {/* Close button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClose(tab.id);
        }}
        aria-label="Close tab"
        className={cn(
          'flex-none w-4 h-4 inline-flex items-center justify-center rounded',
          'transition duration-150',
          'text-text-muted hover:text-text-primary',
          'hover:bg-black/10 dark:hover:bg-white/10',
          isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
        )}
      >
        <X size={12} strokeWidth={2.5} />
      </button>

      <TabPreview tabId={tab.id} title={title} visible={showPreview} position="bottom" />
    </div>
  );
}, tabItemPropsEqual);

TabItem.displayName = 'TabItem';
