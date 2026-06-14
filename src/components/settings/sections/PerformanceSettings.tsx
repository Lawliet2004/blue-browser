import { useEffect, useState } from 'react';
import { Cpu, Moon, Plus, Trash2, Globe } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { Slider } from '@/components/shared/Slider';
import { Button } from '@/components/shared/Button';

interface Props {
  searchQuery?: string;
}

interface MemorySnapshot {
  totalMB: number;
  shellMB: number;
  systemMB: number;
  activeTabs: number;
  asleepTabs: number;
}

const TIMEOUT_PRESETS_MIN = [5, 10, 15, 30, 60, 120, 240];
const THRESHOLD_PRESETS_MB = [500, 1000, 1500, 2000, 3000, 4000];

export function PerformanceSettings(_: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);

  const [mem, setMem] = useState<MemorySnapshot | null>(null);

  // Subscribe to live memory stats so the user can see the impact of their
  // settings in real time.
  useEffect(() => {
    return window.bridge.onMemoryStats((e) => {
      setMem({
        totalMB: e.totalMB,
        shellMB: e.shellMB,
        systemMB: e.systemMB,
        activeTabs: e.activeTabs,
        asleepTabs: e.asleepTabs ?? 0,
      });
    });
  }, []);

  const timeoutIdx = Math.max(
    0,
    TIMEOUT_PRESETS_MIN.findIndex((m) => m === settings.tabSleepTimeoutMinutes),
  );
  const thresholdIdx = Math.max(
    0,
    THRESHOLD_PRESETS_MB.findIndex((m) => m === settings.memoryAutoDiscardThresholdMB),
  );

  return (
    <div className="space-y-8">
      {/* Live status -------------------------------------------------- */}
      <SettingsCard title="Live memory" description="Refreshed every 3 seconds. Total ≈ Browser UI + System + Σ tabs.">
        <div className="grid grid-cols-2 gap-4 py-4">
          <Stat label="Total" value={mem ? `${mem.totalMB} MB` : '—'} />
          <Stat label="Browser UI" value={mem ? `${mem.shellMB} MB` : '—'} />
          <Stat
            label="System"
            value={mem ? `${mem.systemMB} MB` : '—'}
            hint="Main + GPU + utility"
          />
          <Stat label="Active tabs" value={mem ? String(mem.activeTabs) : '—'} />
          <Stat
            label="Asleep tabs"
            value={mem ? String(mem.asleepTabs) : '—'}
            hint={mem && mem.asleepTabs > 0 ? 'Memory reclaimed' : undefined}
          />
        </div>
      </SettingsCard>

      {/* Tab sleep ---------------------------------------------------- */}
      <SettingsCard
        title="Sleeping tabs"
        description="Discards the renderer process for inactive tabs. Click an asleep tab to wake it."
      >
        <SettingsRow
          label="Put inactive tabs to sleep"
          description="Frees the per-tab Chromium renderer when you're not looking at it."
        >
          <Toggle
            checked={settings.tabSleepEnabled}
            onChange={(v) => set('tabSleepEnabled', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Inactivity before sleep"
          description={`A background tab is discarded after ${settings.tabSleepTimeoutMinutes} minute${
            settings.tabSleepTimeoutMinutes === 1 ? '' : 's'
          } of no use.`}
        >
          <div className="w-56">
            <Slider
              min={0}
              max={TIMEOUT_PRESETS_MIN.length - 1}
              step={1}
              value={timeoutIdx}
              onChange={(idx) => set('tabSleepTimeoutMinutes', TIMEOUT_PRESETS_MIN[idx])}
              formatValue={(idx) => formatMinutes(TIMEOUT_PRESETS_MIN[idx])}
            />
          </div>
        </SettingsRow>
      </SettingsCard>

      {/* Memory pressure --------------------------------------------- */}
      <SettingsCard
        title="Memory pressure"
        description="Auto-discard the least-recently-used tabs when total memory grows too large."
      >
        <SettingsRow
          label="Discard tabs under memory pressure"
          description="Pinned tabs and the active tab are exempt."
        >
          <Toggle
            checked={settings.memoryAutoDiscardEnabled}
            onChange={(v) => set('memoryAutoDiscardEnabled', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Memory cap"
          description={`Auto-discard kicks in when total memory exceeds ${settings.memoryAutoDiscardThresholdMB} MB.`}
        >
          <div className="w-56">
            <Slider
              min={0}
              max={THRESHOLD_PRESETS_MB.length - 1}
              step={1}
              value={thresholdIdx}
              onChange={(idx) => set('memoryAutoDiscardThresholdMB', THRESHOLD_PRESETS_MB[idx])}
              formatValue={(idx) => `${THRESHOLD_PRESETS_MB[idx]} MB`}
            />
          </div>
        </SettingsRow>
      </SettingsCard>

      {/* Exceptions --------------------------------------------------- */}
      <SettingsCard
        title="Always keep these sites active"
        description="Memory Saver won't discard tabs for these sites."
      >
        <div className="py-4 space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="e.g. example.com"
              id="new-exception"
              className="flex-1 px-3 py-1.5 rounded-lg bg-surface border border-border-subtle focus:outline-none focus:border-accent-500 text-sm"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const val = e.currentTarget.value.trim();
                  if (val) {
                    const current = settings.memoryDiscardExceptions || [];
                    if (!current.includes(val)) {
                      set('memoryDiscardExceptions', [...current, val]);
                    }
                    e.currentTarget.value = '';
                  }
                }
              }}
            />
            <Button size="sm" onClick={() => {
              const el = document.getElementById('new-exception') as HTMLInputElement;
              const val = el.value.trim();
              if (val) {
                const current = settings.memoryDiscardExceptions || [];
                if (!current.includes(val)) {
                  set('memoryDiscardExceptions', [...current, val]);
                }
                el.value = '';
              }
            }}>Add</Button>
          </div>

          <div className="divide-y divide-border-subtle/30 border border-border-subtle rounded-xl overflow-hidden bg-surface-overlay">
            {(settings.memoryDiscardExceptions || []).length > 0 ? (
              (settings.memoryDiscardExceptions || []).map((site) => (
                <div key={site} className="flex items-center justify-between p-3 hover:bg-surface-hover transition-colors">
                  <div className="flex items-center gap-3">
                    <Globe size={14} className="text-text-secondary" />
                    <span className="text-sm text-text-primary">{site}</span>
                  </div>
                  <button
                    onClick={() => set('memoryDiscardExceptions', (settings.memoryDiscardExceptions || []).filter(s => s !== site))}
                    className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-text-muted italic">
                No sites added to the exception list.
              </div>
            )}
          </div>
        </div>
      </SettingsCard>

      {/* Process model ------------------------------------------------ */}
      <SettingsCard
        title="Process model"
        description="Set at startup — restart the browser if you change anything in this section."
      >
        <SettingsRow
          label="Share processes across same-site tabs"
          description="Cuts memory by 30–40 % when you have multiple tabs of the same site (e.g. several Gmail tabs share one process)."
        >
          <div className="flex flex-col items-end gap-1">
            <Toggle 
              checked={!!settings.experimentalFlags?.['process-per-site']} 
              onChange={(v) => {
                const current = settings.experimentalFlags || {};
                set('experimentalFlags', { ...current, 'process-per-site': v });
              }} 
            />
          </div>
        </SettingsRow>
        <SettingsRow
          label="V8 heap cap per tab"
          description="Each tab's JavaScript heap is capped at 256 MB old-generation + 16 MB young-generation, well below Chrome's default."
        >
          <div className="flex flex-col items-end gap-1">
            <Toggle 
              checked={!!settings.experimentalFlags?.['v8-heap-cap']} 
              onChange={(v) => {
                const current = settings.experimentalFlags || {};
                set('experimentalFlags', { ...current, 'v8-heap-cap': v });
              }} 
            />
          </div>
        </SettingsRow>
      </SettingsCard>

      <p className="text-2xs text-text-muted px-1 flex items-center gap-2">
        <Cpu size={12} />
        Even with all settings enabled, an active tab still costs ~80–150 MB. That's
        Chromium's renderer baseline — no browser can go lower without being a
        different browser.
        <Moon size={12} className="ml-2" />
        Asleep tabs use ~0 MB.
      </p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="px-3 py-2 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] border border-border-subtle/40">
      <div className="text-2xs uppercase tracking-wider text-text-muted">{label}</div>
      <div className="text-base font-semibold tabular-nums text-text-primary mt-0.5">{value}</div>
      {hint && <div className="text-2xs text-text-muted mt-0.5">{hint}</div>}
    </div>
  );
}

function formatMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = m / 60;
  return h === Math.floor(h) ? `${h} hr` : `${h.toFixed(1)} hr`;
}
