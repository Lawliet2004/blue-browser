import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { File, FolderOpen, Eye, X, Check, AlertCircle, Pause } from 'lucide-react';
import { useDownloadsStore } from '@/stores/downloadsStore';
import { IconButton } from '@/components/shared/IconButton';
import { cn } from '@/lib/cn';

export function DownloadShelf() {
  const downloads = useDownloadsStore((s) => s.downloads);
  const shelfOpen = useDownloadsStore((s) => s.shelfOpen);
  const setShelfOpen = useDownloadsStore((s) => s.setShelfOpen);

  const active = downloads.filter((d) => d.state === 'in_progress' || d.state === 'paused');
  const recent = downloads.filter((d) => d.state !== 'in_progress' && d.state !== 'paused').slice(0, 3);
  const visible = [...active, ...recent].slice(0, 5);

  // Auto-dismiss 5s after all complete
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    if (active.length === 0 && shelfOpen && downloads.length > 0) {
      timeout = setTimeout(() => setShelfOpen(false), 5000);
    }
    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [active.length, shelfOpen, downloads, setShelfOpen]);

  if (!shelfOpen || visible.length === 0) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
        className="fixed bottom-0 left-0 right-0 z-40 flex items-center gap-2 px-4 py-2.5
          bg-surface-elevated/95 backdrop-blur-xl
          shadow-[inset_0_8px_16px_-8px_rgba(0,0,0,0.08)] dark:shadow-[inset_0_8px_16px_-8px_rgba(0,0,0,0.3)] shadow-soft-xl"
      >
        <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto scrollbar-none">
          {visible.map((d) => (
            <DownloadChip key={d.id} item={d} />
          ))}
        </div>
        <IconButton size="sm" onClick={() => setShelfOpen(false)} aria-label="Hide shelf">
          <X size={14} />
        </IconButton>
      </motion.div>
    </AnimatePresence>
  );
}

function DownloadChip({ item }: { item: ReturnType<typeof useDownloadsStore.getState>['downloads'][number] }) {
  const pct = item.totalBytes ? Math.round((item.receivedBytes / item.totalBytes) * 100) : 0;
  const isDone = item.state === 'completed';
  const isErrored = item.state === 'interrupted' || item.state === 'cancelled';
  const isPaused = item.state === 'paused';
  const isProgressing = item.state === 'in_progress';

  return (
    <div
      className={cn(
        'flex-none flex items-center gap-2.5 px-3 py-2 rounded-xl',
        'bg-surface-overlay border border-border-subtle/60',
        'min-w-[260px] max-w-[320px]',
        'shadow-soft-sm hover:shadow-soft-md transition-shadow',
      )}
    >
      <div
        className={cn(
          'h-9 w-9 rounded-lg flex items-center justify-center flex-none',
          isDone ? 'bg-emerald-500/10 text-emerald-600' :
          isErrored ? 'bg-red-500/10 text-red-600' :
          isPaused ? 'bg-amber-500/10 text-amber-600' :
          'bg-accent-500/10 text-accent-500',
        )}
      >
        {isDone ? <Check size={16} /> : isErrored ? <AlertCircle size={16} /> : isPaused ? <Pause size={16} /> : <File size={16} />}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-2xs font-medium text-text-primary truncate">{item.filename}</div>
        {isProgressing ? (
          <div className="mt-1 flex items-center gap-2">
            <div className="flex-1 h-1 rounded-full bg-surface-active overflow-hidden">
              <div
                className="h-full bg-accent-500 transition duration-300 origin-left"
                style={{ transform: `scaleX(${pct / 100})` }}
              />
            </div>
            <span className="text-2xs text-text-muted tabular-nums">{pct}%</span>
          </div>
        ) : (
          <div className="text-2xs text-text-muted truncate capitalize">
            {isDone ? `Completed · ${formatBytes(item.totalBytes)}` : item.state.replace('_', ' ')}
          </div>
        )}
      </div>

      {isDone && (
        <div className="flex items-center gap-0.5 flex-none">
          <IconButton size="sm" onClick={() => window.bridge.openDownload(item.id)} aria-label="Open">
            <Eye size={12} />
          </IconButton>
          <IconButton size="sm" onClick={() => window.bridge.showDownloadInFolder(item.id)} aria-label="Show in folder">
            <FolderOpen size={12} />
          </IconButton>
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}
