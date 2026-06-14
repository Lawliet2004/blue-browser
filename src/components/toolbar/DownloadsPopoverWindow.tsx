import { useEffect } from 'react';
import { File, Folder, Play, Pause, X, CheckCircle2, AlertCircle, Trash2, ExternalLink } from 'lucide-react';
import { useDownloadsStore } from '@/stores/downloadsStore';
import { cn } from '@/lib/cn';
import { motion, AnimatePresence } from 'framer-motion';

export function DownloadsPopoverWindow() {
  const downloads = useDownloadsStore((s) => s.downloads);
  const refresh = useDownloadsStore((s) => s.refresh);
  const clear = useDownloadsStore((s) => s.clear);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const handleOpen = (id: number) => {
    window.bridge.openDownload(id);
  };

  const handleShowInFolder = (id: number) => {
    window.bridge.showDownloadInFolder(id);
  };

  const handleCancel = (id: number) => {
    window.bridge.cancelDownload(id);
  };

  const handlePause = (id: number) => {
    window.bridge.pauseDownload(id);
  };

  const handleResume = (id: number) => {
    window.bridge.resumeDownload(id);
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden rounded-2xl border border-border-subtle/60 bg-surface-elevated shadow-soft-xl">
      <div className="flex items-center justify-between border-b border-border-subtle/40 bg-black/[0.02] px-4 py-3 dark:bg-white/[0.02]">
        <h2 className="text-sm font-semibold text-text-primary">Downloads</h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => clear()}
            className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
            title="Clear all"
          >
            <Trash2 size={14} />
          </button>
          <button
            onClick={() => window.close()}
            className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 custom-scrollbar">
        <AnimatePresence initial={false}>
          {downloads.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex h-full flex-col items-center justify-center p-8 text-center"
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-black/[0.03] text-text-muted dark:bg-white/[0.03]">
                <Download size={20} />
              </div>
              <p className="text-sm font-medium text-text-secondary">No downloads yet</p>
              <p className="mt-1 text-xs text-text-muted">Files you download will appear here.</p>
            </motion.div>
          ) : (
            <div className="flex flex-col gap-1">
              {downloads.slice().reverse().map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="group relative flex flex-col rounded-xl border border-transparent p-3 transition hover:border-border-subtle/40 hover:bg-surface-hover"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-black/[0.05] text-text-secondary dark:bg-white/[0.05]">
                      {item.state === 'completed' ? (
                        <File size={16} className="text-accent-500" />
                      ) : item.state === 'cancelled' || item.state === 'interrupted' ? (
                        <AlertCircle size={16} className="text-red-500" />
                      ) : (
                        <div className="relative flex h-4 w-4 items-center justify-center">
                           <Download size={14} className="animate-bounce" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-text-primary" title={item.filename}>
                          {item.filename}
                        </span>
                        {item.state === 'completed' && (
                           <CheckCircle2 size={12} className="text-emerald-500" />
                        )}
                      </div>
                      
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-text-muted">
                        {item.state === 'in_progress' ? (
                          <>
                            <span>{formatSize(item.receivedBytes)} / {formatSize(item.totalBytes)}</span>
                            <span>•</span>
                            <span>{Math.round((item.receivedBytes / item.totalBytes) * 100)}%</span>
                          </>
                        ) : (
                          <>
                            <span>{formatSize(item.totalBytes)}</span>
                            <span>•</span>
                            <span>{item.state.charAt(0).toUpperCase() + item.state.slice(1)}</span>
                          </>
                        )}
                      </div>

                      {item.state === 'in_progress' && (
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/[0.05]">
                          <motion.div
                            className="h-full bg-accent-500 origin-left"
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: item.receivedBytes / item.totalBytes }}
                            transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
                          />
                        </div>
                      )}

                      <div className="mt-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        {item.state === 'completed' ? (
                          <>
                            <button
                              onClick={() => handleOpen(item.id)}
                              className="flex items-center gap-1.5 rounded-md bg-accent-500/10 px-2 py-1 text-[10px] font-medium text-accent-600 transition-colors hover:bg-accent-500/20 dark:text-accent-400"
                            >
                              <ExternalLink size={10} />
                              Open
                            </button>
                            <button
                              onClick={() => handleShowInFolder(item.id)}
                              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium text-text-secondary transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
                            >
                              <Folder size={10} />
                              Folder
                            </button>
                          </>
                        ) : item.state === 'in_progress' ? (
                          <>
                            <button
                              onClick={() => handlePause(item.id)}
                              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium text-text-secondary transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
                            >
                              <Pause size={10} />
                              Pause
                            </button>
                            <button
                              onClick={() => handleCancel(item.id)}
                              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium text-red-500 transition-colors hover:bg-red-500/10"
                            >
                              <X size={10} />
                              Cancel
                            </button>
                          </>
                        ) : item.state === 'interrupted' ? (
                          <button
                            onClick={() => handleResume(item.id)}
                            className="flex items-center gap-1.5 rounded-md bg-accent-500/10 px-2 py-1 text-[10px] font-medium text-accent-600 transition-colors hover:bg-accent-500/20 dark:text-accent-400"
                          >
                            <Play size={10} />
                            Resume
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </AnimatePresence>
      </div>

      <div className="border-t border-border-subtle/40 bg-black/[0.01] p-2 dark:bg-white/[0.01]">
        <button
           onClick={() => {
              window.bridge.requestNewTab('chrome://downloads');
              window.close();
           }}
           className="flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          View all downloads
        </button>
      </div>
    </div>
  );
}

function Download(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" x2="12" y1="15" y2="3" />
    </svg>
  );
}
