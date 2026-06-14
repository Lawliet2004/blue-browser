import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Moon } from 'lucide-react';
import type { MemoryStatsEvent } from '../../../shared/ipc-types';
import { cn } from '@/lib/cn';

type MemoryTier = 'low' | 'medium' | 'high';

function memoryTier(mb: number): MemoryTier {
  if (mb < 600) return 'low';
  if (mb < 1500) return 'medium';
  return 'high';
}

const tierTotalStyles: Record<MemoryTier, string> = {
  low: 'text-emerald-500 dark:text-emerald-400',
  medium: 'text-amber-500 dark:text-amber-400',
  high: 'text-red-500 dark:text-red-400',
};

const tierBarStyles: Record<MemoryTier, string> = {
  low: 'bg-emerald-500/70',
  medium: 'bg-amber-500/70',
  high: 'bg-red-500/70',
};

const DELTA_NOISE_FLOOR_MB = 5;
const DELTA_CLEAR_AFTER_MS = 6000;
const MAX_TAB_ROWS = 6;

export function MemoryPopoverView() {
  const [stats, setStats] = useState<MemoryStatsEvent | null>(null);
  const [tabsData, setTabsData] = useState<Record<string, string>>({});
  const [delta, setDelta] = useState<number>(0);

  const prevTotalRef = useRef<number>(0);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Parse tabs from query string
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabsParam = params.get('tabs');
      if (tabsParam) {
        setTabsData(JSON.parse(tabsParam));
      }
    } catch (e) {
      console.error('Failed to parse tabs data in memory popup window', e);
    }
  }, []);

  // Subscribe to live memory stats
  useEffect(() => {
    const off = window.bridge.onMemoryStats((s) => {
      const prev = prevTotalRef.current;
      prevTotalRef.current = s.totalMB;
      setStats(s);
      if (prev !== 0) {
        const d = s.totalMB - prev;
        if (Math.abs(d) >= DELTA_NOISE_FLOOR_MB) {
          setDelta(d);
          if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
          clearTimerRef.current = setTimeout(() => setDelta(0), DELTA_CLEAR_AFTER_MS);
        }
      }
    });
    return () => {
      off();
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    };
  }, []);

  // Compute breakdown rows
  const rows = useMemo(() => {
    if (!stats) return [] as Array<{ key: string; label: string; mb: number; muted?: boolean; group?: boolean }>;
    
    const tabRows: Array<{ key: string; label: string; mb: number; muted?: boolean; group?: boolean }> = [];
    const processedTabIds = new Set<string>();

    if (stats.tabGroupsByPid) {
      Object.entries(stats.tabGroupsByPid).forEach(([pid, tabIds]) => {
        const pidTotalMB = tabIds.reduce((sum, tid) => sum + (stats.tabsMB[tid] || 0), 0);
        if (tabIds.length > 1) {
          tabRows.push({
            key: `pid-${pid}`,
            label: `Shared Process (${tabIds.length} tabs)`,
            mb: pidTotalMB,
            group: true,
          });
          tabIds.forEach((tid) => processedTabIds.add(tid));
        }
      });
    }

    Object.entries(stats.tabsMB).forEach(([tabId, mb]) => {
      if (!processedTabIds.has(tabId)) {
        const title = tabsData[tabId];
        tabRows.push({
          key: tabId,
          label: rowLabelFor(title, 'Tab'),
          mb,
        });
      }
    });

    tabRows.sort((a, b) => b.mb - a.mb);

    return [
      { key: '__shell', label: 'Browser UI', mb: stats.shellMB },
      { key: '__system', label: 'System processes', mb: stats.systemMB },
      ...tabRows,
    ];
  }, [stats, tabsData]);

  const tier = stats ? memoryTier(stats.totalMB) : 'low';
  const fillPct = stats ? Math.min(100, (stats.totalMB / 2048) * 100) : 0;
  const visibleRows = rows.slice(0, MAX_TAB_ROWS + 2); // +2 = shell + system
  const hiddenRowCount = Math.max(0, rows.length - visibleRows.length);
  const hiddenRowsMB = rows.slice(visibleRows.length).reduce((sum, r) => sum + r.mb, 0);

  return (
    <div className="w-full h-full p-2 select-none overflow-hidden bg-transparent">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
        className={cn(
          'w-full h-full rounded-xl flex flex-col justify-between',
          'border border-neutral-200 dark:border-neutral-800/80',
          'bg-surface-elevated/95 backdrop-blur-xl shadow-xl',
          'p-4 space-y-3',
        )}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-text-primary uppercase tracking-wider">
              Memory
            </span>
            <span className="flex items-center gap-2">
              <AnimatePresence mode="wait">
                {delta !== 0 && (
                  <motion.span
                    key={`delta-${delta}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.25 }}
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[9px] tabular-nums font-medium leading-none',
                      delta > 0 ? 'bg-red-500/10 text-red-400' : 'bg-emerald-500/10 text-emerald-400',
                    )}
                  >
                    {delta > 0 ? `+${delta} MB` : `${delta} MB`}
                  </motion.span>
                )}
              </AnimatePresence>
              <span className={cn('text-[11px] font-bold tabular-nums', tierTotalStyles[tier])}>
                {stats ? fmt(stats.totalMB) : '—'} total
              </span>
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
            <motion.div
              className={cn('h-full rounded-full', tierBarStyles[tier])}
              animate={{ scaleX: fillPct / 100 }}
              style={{ transformOrigin: 'left' }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>

          <div className="space-y-1.5">
            {visibleRows.map((r) => (
              <Row key={r.key} label={r.label} value={fmt(r.mb)} group={r.group} />
            ))}
            {hiddenRowCount > 0 && (
              <Row
                label={`+${hiddenRowCount} more tab${hiddenRowCount === 1 ? '' : 's'}`}
                value={fmt(hiddenRowsMB)}
                muted
              />
            )}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800/60">
          <div className="text-[9px] text-text-muted flex items-center justify-between">
            <span>
              {stats ? `${stats.activeTabs} active` : 'Loading…'}
              {stats?.asleepTabs ? ` · ${stats.asleepTabs} asleep` : ''}
            </span>
            {!!stats?.asleepTabs && (
              <span className="inline-flex items-center gap-0.5 text-text-secondary">
                <Moon size={9} /> {stats.asleepTabs}
              </span>
            )}
          </div>
          <p className="text-[9px] leading-relaxed text-text-muted">
            Updates every 3 s. Same-site tabs share a renderer; their memory is
            estimated by even split.
          </p>
        </div>
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmt(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb} MB`;
}

function rowLabelFor(title: string | undefined, fallback: string): string {
  if (!title) return fallback;
  const t = title.trim() || fallback;
  return t.length > 28 ? t.slice(0, 27) + '…' : t;
}

function Row({
  label,
  value,
  muted,
  group,
}: {
  label: string;
  value: string;
  muted?: boolean;
  group?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span
        className={cn(
          'text-[10px] truncate min-w-0 flex items-center gap-1.5',
          muted ? 'text-text-muted italic' : 'text-text-secondary',
          group && 'font-medium text-text-primary',
        )}
      >
        {group && <div className="w-1 h-1 rounded-full bg-accent-500" />}
        {label}
      </span>
      <span
        className={cn(
          'text-[10px] font-medium tabular-nums flex-none',
          muted ? 'text-text-muted' : 'text-text-primary',
        )}
      >
        {value}
      </span>
    </div>
  );
}
