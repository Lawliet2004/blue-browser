import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Cpu, Database, SquareTerminal, Trash2 } from 'lucide-react';
import type { TaskManagerEntry } from '@shared/ipc-types';
import { cn } from '@/lib/cn';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function TaskManagerOverlay({ open, onClose }: Props) {
  const [entries, setEntries] = useState<TaskManagerEntry[]>([]);
  const [sortKey, setSortKey] = useState<'cpuPercent' | 'memoryMB' | 'title'>('cpuPercent');
  const [sortAsc, setSortAsc] = useState(false);

  const fetchStats = useCallback(async () => {
    try {
      const stats = await window.bridge.getTaskManagerStats();
      setEntries(stats);
    } catch (err) {
      console.error('[task-manager] fetch failed:', err);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    fetchStats();
    const timer = setInterval(fetchStats, 2000);
    return () => clearInterval(timer);
  }, [open, fetchStats]);

  const sorted = [...entries].sort((a, b) => {
    const dir = sortAsc ? 1 : -1;
    if (sortKey === 'title') return dir * a.title.localeCompare(b.title);
    return dir * ((a[sortKey] as number) - (b[sortKey] as number));
  });

  const totalMemory = entries.reduce((s, e) => s + e.memoryMB, 0);
  const icon = (t: string) => {
    switch (t) {
      case 'shell': return <SquareTerminal size={12} className="text-accent-500" />;
      case 'gpu': return <Cpu size={12} className="text-purple-500" />;
      default: return <Database size={12} className="text-text-secondary" />;
    }
  };

  const handleEndTask = async (tabId: string) => {
    if (tabId.startsWith('pid:')) return;
    try {
      await window.bridge.closeTab(tabId);
      fetchStats();
    } catch { /* ignore */ }
  };

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  };

  const SortArrow = ({ col }: { col: typeof sortKey }) => {
    if (sortKey !== col) return null;
    return <span className="ml-1 text-[9px]">{sortAsc ? '▲' : '▼'}</span>;
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="w-[720px] max-h-[70vh] rounded-2xl bg-surface-base border border-border-subtle shadow-soft-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-border-subtle bg-surface-overlay/80">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-accent-500/15 flex items-center justify-center">
                  <Cpu size={14} className="text-accent-500" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-text-primary">Task Manager</h2>
                  <p className="text-[10px] text-text-secondary">
                    {entries.length} processes · {totalMemory} MB
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-7 h-7 rounded-lg hover:bg-white/5 flex items-center justify-center transition-colors"
              >
                <X size={14} className="text-text-secondary" />
              </button>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-y-auto min-h-0 text-xs">
              <table className="w-full border-collapse">
                <thead className="sticky top-0 z-10 bg-surface-base border-b border-border-subtle">
                  <tr className="text-[10px] font-semibold text-text-secondary uppercase tracking-wider">
                    <th className="text-left px-4 py-2 w-8" />
                    <th
                      className="text-left px-2 py-2 cursor-pointer hover:text-text-primary select-none"
                      onClick={() => toggleSort('title')}
                    >
                      Process <SortArrow col="title" />
                    </th>
                    <th className="text-left px-2 py-2">Type</th>
                    <th
                      className="text-right px-2 py-2 cursor-pointer hover:text-text-primary select-none"
                      onClick={() => toggleSort('cpuPercent')}
                    >
                      CPU <SortArrow col="cpuPercent" />
                    </th>
                    <th
                      className="text-right px-2 py-2 cursor-pointer hover:text-text-primary select-none"
                      onClick={() => toggleSort('memoryMB')}
                    >
                      Memory <SortArrow col="memoryMB" />
                    </th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((entry) => (
                    <tr
                      key={entry.tabId}
                      className={cn(
                        'border-b border-border-subtle/40 transition-colors',
                        entry.asleep ? 'opacity-40' : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.02]',
                      )}
                    >
                      <td className="px-4 py-2.5 text-text-secondary">{icon(entry.processType)}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          {entry.favicon && (
                            <img src={entry.favicon} alt="" className="w-4 h-4 rounded" />
                          )}
                          <div className="min-w-0">
                            <div className="truncate max-w-[280px] font-medium text-text-primary">
                              {entry.title || 'Untitled'}
                            </div>
                            <div className="text-[9px] text-text-muted truncate max-w-[280px] font-mono">
                              {entry.url || `PID: ${entry.pid}`}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-text-secondary font-mono text-[10px] capitalize">
                        {entry.processType}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-text-primary">
                        {entry.cpuPercent.toFixed(1)}%
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-text-primary font-medium">
                        {entry.memoryMB} MB
                      </td>
                      <td className="pr-3 py-2.5 text-right">
                        {entry.processType === 'tab' && !entry.tabId.startsWith('pid:') && (
                          <button
                            onClick={() => handleEndTask(entry.tabId)}
                            className="p-1 rounded hover:bg-red-500/10 text-text-secondary hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                            title="End process"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {entries.length === 0 && (
                <div className="text-center py-16 text-text-secondary text-xs">
                  No processes found
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 border-t border-border-subtle bg-surface-overlay/50 text-[10px] text-text-muted text-center">
              Shift + Esc to toggle · End a tab process to force-close it
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
