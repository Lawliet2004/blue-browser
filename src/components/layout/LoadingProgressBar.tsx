import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useBrowserStore } from '@/stores/browserStore';

export function LoadingProgressBar() {
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const isLoading = useBrowserStore((s) => {
    if (!s.activeTabId) return false;
    return s.tabs.find((t) => t.id === s.activeTabId)?.loading ?? false;
  });

  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const lastTabIdRef = useRef<string | null>(null);
  const wasLoadingRef = useRef(false);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    let timeout: ReturnType<typeof setTimeout> | null = null;

    const tabChanged = lastTabIdRef.current !== activeTabId;
    lastTabIdRef.current = activeTabId;

    if (isLoading) {
      wasLoadingRef.current = true;
      if (tabChanged) {
        setProgress(30);
        setVisible(true);
      } else {
        setVisible(true);
        setProgress((p) => (p < 30 ? 30 : p));
      }

      interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) return 90;
          const remaining = 90 - prev;
          const step = Math.max(0.5, remaining * 0.05);
          return Math.min(90, prev + step);
        });
      }, 150);
    } else {
      if (tabChanged) {
        wasLoadingRef.current = false;
        setVisible(false);
        setProgress(0);
      } else if (wasLoadingRef.current) {
        setProgress(100);
        timeout = setTimeout(() => {
          wasLoadingRef.current = false;
          setVisible(false);
        }, 250);
      }
    }

    return () => {
      if (interval) clearInterval(interval);
      if (timeout) clearTimeout(timeout);
    };
  }, [isLoading, activeTabId]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="absolute left-0 right-0 bottom-0 h-[2.5px] z-50 bg-black/[0.03] dark:bg-white/[0.03] overflow-hidden pointer-events-none"
        >
          <motion.div
            className="h-full bg-accent-500 shadow-[0_0_8px_rgba(26,115,232,0.6)]"
            style={{ width: '100%', transformOrigin: 'left' }}
            animate={{ scaleX: progress / 100 }}
            transition={{
              duration: progress === 100 ? 0.15 : 0.35,
              ease: 'easeOut',
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
