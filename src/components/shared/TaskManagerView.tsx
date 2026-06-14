import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, ChevronDown, ChevronUp, ChevronsUpDown, Cpu, Globe, Layers, Moon, Server, X, Zap } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { TaskManagerEntry } from '../../../shared/ipc-types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const POLL_MS = 2000;

type SortKey = 'title' | 'memoryMB' | 'cpuPercent' | 'processType' | 'pid';
type SortDir = 'asc' | 'desc';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function fmtMem(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(0)} MB`;
}

function fmtCpu(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

function resourceLevel(cpu: number, mem: number): 'low' | 'medium' | 'high' {
  if (cpu > 50 || mem > 1500) return 'high';
  if (cpu > 20 || mem > 500) return 'medium';
  return 'low';
}

const processTypeIcon: Record<TaskManagerEntry['processType'], React.ReactNode> = {
  tab: <Globe size={13} className="shrink-0" />,
  shell: <Layers size={13} className="shrink-0" />,
  gpu: <Zap size={13} className="shrink-0" />,
  utility: <Server size={13} className="shrink-0" />,
  other: <Server size={13} className="shrink-0" />,
};

const processTypeLabel: Record<TaskManagerEntry['processType'], string> = {
  tab: 'Tab',
  shell: 'Browser',
  gpu: 'GPU Process',
  utility: 'Utility',
  other: 'Other',
};

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------
function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <ChevronsUpDown size={12} className="text-white/20 shrink-0" />;
  return dir === 'asc'
    ? <ChevronUp size={12} className="text-accent-400 shrink-0" />
    : <ChevronDown size={12} className="text-accent-400 shrink-0" />;
}

function Th({
  label,
  sortKey,
  current,
  dir,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const active = current === sortKey;
  return (
    <th
      className={cn(
        'px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider cursor-pointer select-none',
        'text-white/40 hover:text-white/70 transition-colors',
        active && 'text-white/80',
        className,
      )}
      onClick={() => onSort(sortKey)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <SortIcon active={active} dir={dir} />
      </span>
    </th>
  );
}

function ResourceBar({ value, max, level }: { value: number; max: number; level: 'low' | 'medium' | 'high' }) {
  const pct = Math.min(100, max > 0 ? (value / max) * 100 : 0);
  const barColor = {
    low: 'bg-emerald-500/50',
    medium: 'bg-amber-500/50',
    high: 'bg-red-500/60',
  }[level];
  return (
    <div className="w-16 h-1 rounded-full bg-white/10 overflow-hidden">
      <motion.div
        className={cn('h-full rounded-full origin-left', barColor)}
        animate={{ scaleX: pct / 100 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------
export function TaskManagerView() {
  const [entries, setEntries] = useState<TaskManagerEntry[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>('memoryMB');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [endingTasks, setEndingTasks] = useState<Set<string>>(new Set());
  const [killFeedback, setKillFeedback] = useState<{ id: string; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const killFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      const stats = await window.bridge.getTaskManagerStats();
      setEntries(stats);
      setError(null);
    } catch (e) {
      console.error('Failed to fetch process statistics:', e);
      setError('Failed to fetch process info.');
    }
  }, []);

  useEffect(() => {
    fetchStats();
    timerRef.current = setInterval(fetchStats, POLL_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (killFeedbackTimer.current) clearTimeout(killFeedbackTimer.current);
    };
  }, [fetchStats]);

  // Sort
  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const sorted = useMemo(
    () => [...entries].sort((a, b) => {
      let av: string | number = a[sortKey] as string | number;
      let bv: string | number = b[sortKey] as string | number;
      if (typeof av === 'string' && typeof bv === 'string') {
        av = av.toLowerCase();
        bv = bv.toLowerCase();
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    }),
    [entries, sortKey, sortDir],
  );

  const maxMem = useMemo(() => Math.max(...entries.map((e) => e.memoryMB), 1), [entries]);
  const maxCpu = useMemo(() => Math.max(...entries.map((e) => e.cpuPercent), 1), [entries]);

  // Selection
  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // End task
  const handleEndTask = async () => {
    const toEnd = [...selected];
    if (toEnd.length === 0) return;

    setEndingTasks(new Set(toEnd));
    let lastLabel = '';

    for (const id of toEnd) {
      const entry = entries.find((e) => e.tabId === id);
      if (!entry) continue;
      lastLabel = entry.title || processTypeLabel[entry.processType];

      // Block ending the main Browser process
      if (entry.processType === 'shell') continue;

      try {
        if (entry.processType === 'tab') {
          await window.bridge.endTask(entry.tabId);
        } else {
          await window.bridge.killProcess(entry.pid);
        }
      } catch (err) {
        console.warn('Failed to end task / kill process:', err);
      }
    }

    if (lastLabel) {
      setKillFeedback({ id: toEnd[0], label: lastLabel });
      if (killFeedbackTimer.current) clearTimeout(killFeedbackTimer.current);
      killFeedbackTimer.current = setTimeout(() => setKillFeedback(null), 3000);
    }

    setSelected(new Set());
    setEndingTasks(new Set());
    setTimeout(fetchStats, 200);
  };

  const anySelected = selected.size > 0;
  const allSelectedAreShell = [...selected].every((id) => {
    const e = entries.find((x) => x.tabId === id);
    return e?.processType === 'shell';
  });

  // Totals for footer
  const totalMem = useMemo(() => entries.reduce((s, e) => s + e.memoryMB, 0), [entries]);
  const totalCpu = useMemo(() => entries.reduce((s, e) => s + e.cpuPercent, 0), [entries]);

  return (
    <div
      className="w-full h-screen flex flex-col overflow-hidden select-none"
      style={{
        background: 'linear-gradient(135deg, #0f0f12 0%, #13111a 50%, #0f0f12 100%)',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
              <Cpu size={16} className="text-violet-400" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight leading-none">Task Manager</h1>
              <p className="text-[10px] text-white/40 mt-0.5">{entries.length} process{entries.length !== 1 ? 'es' : ''}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Totals chips */}
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-white/5 border border-white/10 text-white/60 tabular-nums">
              CPU {fmtCpu(totalCpu)}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-white/5 border border-white/10 text-white/60 tabular-nums">
              Mem {fmtMem(totalMem)}
            </span>
          </div>

          <button
            id="task-manager-end-task"
            disabled={!anySelected || allSelectedAreShell}
            onClick={handleEndTask}
            className={cn(
              'px-4 py-1.5 rounded-lg text-[11px] font-semibold transition duration-150',
              anySelected && !allSelectedAreShell
                ? 'bg-red-500/90 hover:bg-red-500 text-white shadow-lg shadow-red-500/20 cursor-pointer'
                : 'bg-white/5 text-white/25 cursor-not-allowed',
            )}
          >
            End Process
          </button>
        </div>
      </div>

      {/* Error banner */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mx-6 mt-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs"
          >
            <AlertCircle size={13} />
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Kill feedback toast */}
      <AnimatePresence>
        {killFeedback && (
          <motion.div
            key={killFeedback.id}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute top-16 right-6 z-50 flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-800/90 border border-white/10 text-white text-xs shadow-xl"
          >
            <X size={12} className="text-red-400" />
            Ended <span className="font-medium truncate max-w-[160px]">{killFeedback.label}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Table */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full border-collapse table-auto">
          <thead className="sticky top-0 z-10">
            <tr
              style={{
                background: 'rgba(15, 15, 18, 0.95)',
                backdropFilter: 'blur(12px)',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <th className="w-8 px-4 py-2.5" />
              <Th label="Process" sortKey="title" current={sortKey} dir={sortDir} onSort={handleSort} className="w-auto" />
              <Th label="CPU" sortKey="cpuPercent" current={sortKey} dir={sortDir} onSort={handleSort} className="w-36 text-right" />
              <Th label="Memory" sortKey="memoryMB" current={sortKey} dir={sortDir} onSort={handleSort} className="w-40 text-right" />
              <Th label="Type" sortKey="processType" current={sortKey} dir={sortDir} onSort={handleSort} className="w-28" />
              <Th label="PID" sortKey="pid" current={sortKey} dir={sortDir} onSort={handleSort} className="w-24 text-right" />
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {sorted.map((entry) => {
                const isSelected = selected.has(entry.tabId);
                const isEnding = endingTasks.has(entry.tabId);
                const level = resourceLevel(entry.cpuPercent, entry.memoryMB);
                const isShell = entry.processType === 'shell';
                const canEnd = !isShell;

                return (
                  <motion.tr
                    key={entry.tabId}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: isEnding ? 0.4 : 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => toggleSelect(entry.tabId)}
                    className={cn(
                      'cursor-pointer transition-colors duration-100 border-b border-white/[0.03]',
                      isSelected
                        ? 'bg-violet-500/10 border-violet-500/20'
                        : 'hover:bg-white/[0.03]',
                    )}
                  >
                    {/* Checkbox */}
                    <td className="px-4 py-2.5">
                      <div
                        className={cn(
                          'w-3.5 h-3.5 rounded border transition duration-150 flex items-center justify-center',
                          isSelected
                            ? 'bg-violet-500 border-violet-500'
                            : 'border-white/20 bg-transparent',
                          !canEnd && 'opacity-30',
                        )}
                      >
                        {isSelected && (
                          <svg viewBox="0 0 10 8" fill="none" className="w-2 h-2">
                            <path d="M1 4l3 3 5-6" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </div>
                    </td>

                    {/* Process name */}
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {entry.favicon ? (
                          <img
                            src={entry.favicon}
                            alt=""
                            className="w-4 h-4 rounded shrink-0 object-contain"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <span className={cn('text-white/40', isShell && 'text-violet-400')}>
                            {processTypeIcon[entry.processType]}
                          </span>
                        )}
                        <div className="min-w-0">
                          <span
                            className={cn(
                              'block text-[12px] font-medium truncate leading-tight',
                              isShell ? 'text-white/90' : 'text-white/75',
                            )}
                          >
                            {entry.title || processTypeLabel[entry.processType]}
                          </span>
                          {entry.url && !entry.url.startsWith('chrome://') && (
                            <span className="block text-[10px] text-white/30 truncate leading-tight mt-0.5">
                              {entry.url}
                            </span>
                          )}
                          {entry.asleep && (
                            <span className="inline-flex items-center gap-1 text-[9px] text-amber-400/70 mt-0.5">
                              <Moon size={8} />
                              Sleeping
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* CPU */}
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <ResourceBar value={entry.cpuPercent} max={maxCpu} level={level} />
                        <span
                          className={cn(
                            'text-[11px] tabular-nums font-medium w-12 text-right',
                            level === 'high' ? 'text-red-400' : level === 'medium' ? 'text-amber-400' : 'text-white/50',
                          )}
                        >
                          {fmtCpu(entry.cpuPercent)}
                        </span>
                      </div>
                    </td>

                    {/* Memory */}
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <ResourceBar value={entry.memoryMB} max={maxMem} level={level} />
                        <span
                          className={cn(
                            'text-[11px] tabular-nums font-medium w-16 text-right',
                            level === 'high' ? 'text-red-400' : level === 'medium' ? 'text-amber-400' : 'text-white/50',
                          )}
                        >
                          {fmtMem(entry.memoryMB)}
                        </span>
                      </div>
                    </td>

                    {/* Type */}
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium',
                          isShell
                            ? 'bg-violet-500/15 text-violet-300 border border-violet-500/20'
                            : entry.processType === 'gpu'
                            ? 'bg-blue-500/15 text-blue-300 border border-blue-500/20'
                            : 'bg-white/5 text-white/40 border border-white/10',
                        )}
                      >
                        {processTypeIcon[entry.processType]}
                        {processTypeLabel[entry.processType]}
                      </span>
                    </td>

                    {/* PID */}
                    <td className="px-4 py-2.5 text-right">
                      <span className="text-[11px] tabular-nums text-white/30">{entry.pid}</span>
                    </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>

        {entries.length === 0 && !error && (
          <div className="flex items-center justify-center py-20 text-white/20 text-sm">
            Loading processes…
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        className="flex items-center justify-between px-6 py-2.5 border-t border-white/[0.06] shrink-0"
        style={{ background: 'rgba(15, 15, 18, 0.95)' }}
      >
        <span className="text-[10px] text-white/25">
          Refreshes every {POLL_MS / 1000}s · Click a row to select · Shift+Esc to open
        </span>
        <span className="text-[10px] text-white/25 tabular-nums">
          {selected.size > 0 ? `${selected.size} selected` : `${entries.length} total`}
        </span>
      </div>
    </div>
  );
}
