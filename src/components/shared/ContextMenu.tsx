import { useEffect, useRef, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/cn';

export interface MenuItem {
  type?: 'item' | 'separator';
  label?: string;
  icon?: ReactNode;
  shortcut?: string;
  disabled?: boolean;
  destructive?: boolean;
  onSelect?: () => void;
}

interface ContextMenuProps {
  open: boolean;
  position: { x: number; y: number };
  onClose: () => void;
  items: MenuItem[];
  width?: number;
}

export function ContextMenu({ open, position, onClose, items, width = 220 }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const adjusted = adjustPosition(position, width, items.length);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.13, ease: [0.4, 0, 0.2, 1] }}
          style={{ top: adjusted.y, left: adjusted.x, width }}
          className={cn(
            'fixed z-[9999] py-1.5 rounded-xl glass shadow-soft-lg',
            'origin-top-left',
          )}
        >
          {items.map((item, i) => {
            if (item.type === 'separator') {
              return <div key={i} className="my-1.5 h-1.5 bg-black/[0.015] dark:bg-white/[0.015]" />;
            }
            return (
              <button
                key={i}
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled) return;
                  item.onSelect?.();
                  onClose();
                }}
                className={cn(
                  'w-full px-3 py-1.5 flex items-center gap-3 text-sm text-left',
                  'transition-colors duration-100',
                  'disabled:opacity-40 disabled:cursor-not-allowed',
                  item.destructive
                    ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10'
                    : 'text-text-primary hover:bg-surface-hover',
                )}
              >
                {item.icon && <span className="flex-none w-4 flex justify-center text-text-secondary">{item.icon}</span>}
                <span className="flex-1 truncate">{item.label}</span>
                {item.shortcut && (
                  <span className="text-2xs text-text-muted font-mono">{item.shortcut}</span>
                )}
              </button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function adjustPosition(p: { x: number; y: number }, width: number, itemCount: number) {
  const height = itemCount * 30 + 12;
  const maxX = window.innerWidth - width - 8;
  const maxY = window.innerHeight - height - 8;
  return {
    x: Math.min(Math.max(8, p.x), Math.max(8, maxX)),
    y: Math.min(Math.max(8, p.y), Math.max(8, maxY)),
  };
}
