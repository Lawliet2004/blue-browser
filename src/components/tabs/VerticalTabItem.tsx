import { memo, useCallback, useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, Volume2, VolumeX, Pin, Moon } from 'lucide-react';
import type { Tab } from '@shared/tab-types';
import { Favicon } from '@/components/shared/Favicon';
import { Spinner } from '@/components/shared/Spinner';
import { cn } from '@/lib/cn';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { TabPreview } from './TabPreview';

interface VerticalTabItemProps {
  tab: Tab;
  isActive: boolean;
  isSelected?: boolean;
  collapsed?: boolean;
  tabIndex?: number;
  onActivate: (e: React.MouseEvent | React.KeyboardEvent) => void;
  onClose: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

function tabItemPropsEqual(prev: VerticalTabItemProps, next: VerticalTabItemProps) {
  return prev.tab === next.tab
    && prev.isActive === next.isActive
    && prev.isSelected === next.isSelected
    && prev.collapsed === next.collapsed
    && prev.tabIndex === next.tabIndex;
}

export const VerticalTabItem = memo(function VerticalTabItem({
  tab,
  isActive,
  isSelected,
  collapsed,
  tabIndex = -1,
  onActivate,
  onClose,
  onContextMenu,
}: VerticalTabItemProps) {
  const group = useBrowserStore((s) => s.tabGroups.find((g) => g.id === tab.groupId));
  const title = tab.title || (tab.isInternal ? 'New Tab' : tab.url);
  const isAsleep = !!tab.asleep;

  const [showPreview, setShowPreview] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnter = useCallback(() => {
    const showTabPreviewsOnHover = useSettingsStore.getState().settings.showTabPreviewsOnHover;
    if (!showTabPreviewsOnHover) return;

    hoverTimeoutRef.current = setTimeout(() => {
      // Snapshot the bounding rect right as the preview is about to appear so
      // the portal can position correctly even after scroll or layout changes.
      if (tabRef.current) {
        setAnchorRect(tabRef.current.getBoundingClientRect());
      }
      setShowPreview(true);
    }, 400);
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setShowPreview(false);
    setAnchorRect(null);
  }, []);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  const handleAuxClick = useCallback((e: React.MouseEvent) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  }, [onClose]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate(e); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); onClose(); }
  }, [onActivate, onClose]);

  const handleCloseClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onClose();
  }, [onClose]);

  const handleAudioClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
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
    <motion.div
      ref={tabRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseDown={handleMouseDown}
      onAuxClick={handleAuxClick}
      onClick={onActivate}
      onKeyDown={handleKeyDown}
      onContextMenu={onContextMenu}
      className={cn(
        'group relative flex items-center cursor-default no-drag rounded-md transition-colors duration-150 focus-ring',
        'w-full h-10 px-2 justify-start gap-3', // Stable layout
        isActive && !collapsed
          ? 'bg-white/[0.16] text-white'
          : isSelected && !collapsed
            ? 'bg-white/[0.12] text-white'
            : !collapsed
              ? 'text-[#d7d7dc] hover:bg-white/[0.08] hover:text-white'
              : 'text-[#d7d7dc]',
        collapsed && isActive && 'bg-white/[0.12]',
      )}
      style={{
        transform: 'translateZ(0)',
        willChange: 'transform',
      }}
      role="tab"
      aria-selected={isActive}
      aria-label={isAsleep ? `${title} (asleep)` : title}
      tabIndex={tabIndex}
      data-tab-id={tab.id}
    >
      {/* Active indicator bar */}
      {isActive && (
        <motion.div
          layoutId="vtab-indicator"
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-accent-500 z-10"
          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
        />
      )}

      {/* Group accent bar */}
      {group && (
        <div
          className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-lg"
          style={{ backgroundColor: group.color }}
        />
      )}

      {/* Favicon / spinner — dimmed when asleep. In collapsed mode, renders as a centered rounded pill with its own hover/active bg. */}
      <div
        className={cn(
          'flex items-center justify-center relative flex-none',
          'w-9 h-8 rounded-full transition-colors duration-150', // Fixed size icon container
          !collapsed && 'group-hover:bg-white/[0.10]',
          isAsleep && 'opacity-50 grayscale',
          collapsed && isActive && 'bg-white/[0.18]',
        )}
      >
        {tab.loading ? (
          <Spinner size={16} className="text-[#f1f1f3]" />
        ) : (
          <Favicon url={tab.url} src={tab.favicon} size={18} />
        )}
        
        {/* Collapsed indicators (audio/muted/sleep/pinned badge overlays on the icon) */}
        {collapsed && (
          <>
            {tab.audible && !tab.muted && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#8ea7ff] ring-2 ring-[#3b3b40]" />
            )}
            {tab.muted && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#b9b9c0] ring-2 ring-[#3b3b40]" />
            )}
            {isAsleep && !tab.audible && !tab.muted && (
              <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#2f2f34] text-[#d7d7dc] ring-2 ring-[#3b3b40] inline-flex items-center justify-center">
                <Moon size={7} strokeWidth={2.5} />
              </span>
            )}
            {tab.pinned && (
              <span className="absolute -bottom-1 -right-1">
                <Pin size={7} className="text-accent-500 fill-accent-500" />
              </span>
            )}
          </>
        )}
      </div>

      {/* Title — softer when asleep, collapses smoothly */}
      <span
        className={cn(
          'min-w-0 truncate text-[14px] leading-tight font-semibold transition-[opacity,transform] duration-200 ease-in-out',
          isAsleep ? 'text-[#a7a7ad] italic' : isActive ? 'text-white' : 'text-[#f1f1f3]',
          collapsed ? 'opacity-0 scale-95 pointer-events-none invisible' : 'flex-1 opacity-100 scale-100'
        )}
      >
        {title}
      </span>

      {/* Asleep badge */}
      {isAsleep && !collapsed && (
        <span
          className="flex-none inline-flex items-center justify-center text-text-muted transition-opacity duration-150"
          title="Tab asleep — click to wake"
          aria-hidden="true"
        >
          <Moon size={11} strokeWidth={2} />
        </span>
      )}

      {/* Pinned badge */}
      {tab.pinned && !collapsed && (
        <Pin size={11} className="flex-none text-accent-500 fill-accent-500/50 transition-opacity duration-150" />
      )}

      {/* Audio indicator */}
      {tab.audible && !collapsed && (
        <button
          onClick={handleAudioClick}
          className="flex-none text-[#d7d7dc] hover:text-white transition-colors duration-150"
          aria-label={tab.muted ? 'Unmute tab' : 'Mute tab'}
        >
          {tab.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
        </button>
      )}

      {/* Close button — slides in on hover */}
      {!collapsed && (
        <button
          onClick={handleCloseClick}
          aria-label="Close tab"
          className={cn(
            'flex-none w-5 h-5 inline-flex items-center justify-center rounded-md',
            'transition duration-150',
            'text-[#d7d7dc] hover:text-white hover:bg-white/10',
            isActive
              ? 'opacity-70 hover:opacity-100'
              : 'opacity-0 group-hover:opacity-70 group-hover:hover:opacity-100',
          )}
        >
          <X size={12} strokeWidth={2.5} />
        </button>
      )}

      <TabPreview
        tabId={tab.id}
        title={title}
        visible={showPreview}
        anchorRect={anchorRect}
        position="right"
      />
    </motion.div>
  );
}, tabItemPropsEqual);
