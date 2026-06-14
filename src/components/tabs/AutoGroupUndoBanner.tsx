import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, X, Sparkles } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { cn } from '@/lib/cn';

export function AutoGroupUndoBanner() {
  const visible = useBrowserStore((s) => s.undoBannerVisible);
  const setVisible = useBrowserStore((s) => s.setUndoBannerVisible);
  const restoreSnapshot = useBrowserStore((s) => s.restoreTabGroupsSnapshot);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
          className={cn(
            'fixed bottom-6 right-6 z-50 flex items-center gap-3.5 px-4 py-3 rounded-xl select-none',
            'bg-surface-elevated/95 border border-border-subtle shadow-soft-2xl backdrop-blur-sm'
          )}
        >
          <div className="flex items-center gap-2 text-accent-500">
            <Sparkles size={15} className="animate-pulse" />
            <span className="text-xs font-semibold tracking-wide">Tabs auto-grouped</span>
          </div>

          <div className="h-4 w-px bg-border-subtle/70" />

          <button
            onClick={restoreSnapshot}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold text-text-primary hover:bg-surface-hover transition-colors duration-150"
          >
            <RotateCcw size={12} />
            <span>Undo</span>
          </button>

          <button
            onClick={() => setVisible(false)}
            className="rounded-lg p-1 text-text-muted hover:bg-surface-hover hover:text-text-primary transition-colors duration-150"
            title="Dismiss"
          >
            <X size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
