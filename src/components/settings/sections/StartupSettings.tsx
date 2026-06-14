import { Plus, X, FilePlus, RefreshCcw, Pin } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsCard } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { cn } from '@/lib/cn';
import type { StartupMode } from '@shared/settings-types';

interface Props {
  searchQuery?: string;
}

export function StartupSettings({ searchQuery = '' }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);

  const update = (mode: StartupMode) => set('startupMode', mode);

  const addUrl = () => {
    const url = prompt('Enter URL to open on startup:');
    if (!url) return;
    set('startupUrls', [...settings.startupUrls, url]);
  };

  const removeUrl = (idx: number) => {
    set(
      'startupUrls',
      settings.startupUrls.filter((_, i) => i !== idx),
    );
  };

  const options: { id: StartupMode; title: string; desc: string; icon: any }[] = [
    { id: 'newtab', title: 'Open the New Tab page', desc: 'Start fresh every time.', icon: FilePlus },
    { id: 'continue', title: 'Continue where you left off', desc: 'Reopen tabs from your last session.', icon: RefreshCcw },
    { id: 'specific', title: 'Open a specific page or set of pages', desc: 'Custom set of URLs.', icon: Pin },
  ];

  return (
    <div className="space-y-8">
      <SettingsCard title="On startup">
        <div className="py-4 space-y-3">
          {options.map((opt) => {
            const active = settings.startupMode === opt.id;
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                onClick={() => update(opt.id)}
                className={cn(
                  'w-full flex items-start gap-3 p-4 rounded-xl text-left transition',
                  active
                    ? 'bg-accent-50/45 dark:bg-accent-900/25 ring-2 ring-accent-500/50 shadow-soft-sm'
                    : 'bg-surface-overlay hover:bg-surface-hover shadow-soft-sm',
                )}
              >
                <div
                  className={cn(
                    'h-9 w-9 rounded-lg flex items-center justify-center flex-none',
                    active ? 'bg-accent-500 text-white' : 'bg-surface-elevated text-text-secondary',
                  )}
                >
                  <Icon size={16} />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-text-primary">{opt.title}</div>
                  <div className="text-2xs text-text-muted mt-0.5">{opt.desc}</div>
                </div>
                <div
                  className={cn(
                    'mt-1 h-5 w-5 rounded-full border-2 flex items-center justify-center flex-none',
                    active ? 'border-accent-500' : 'border-border-default',
                  )}
                >
                  {active && <div className="h-2.5 w-2.5 rounded-full bg-accent-500" />}
                </div>
              </button>
            );
          })}
        </div>

        {settings.startupMode === 'specific' && (
          <div className="py-4 mt-2">
            <div className="space-y-2">
              {settings.startupUrls.length === 0 && (
                <div className="text-2xs text-text-muted py-2">No URLs added yet.</div>
              )}
              {settings.startupUrls.map((url, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg bg-surface-overlay shadow-soft-sm"
                >
                  <span className="flex-1 truncate text-sm text-text-primary">{url}</span>
                  <button
                    onClick={() => removeUrl(idx)}
                    className="h-6 w-6 inline-flex items-center justify-center rounded text-text-muted hover:bg-surface-hover"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={addUrl} className="mt-3">
              <Plus size={14} /> Add a new page
            </Button>
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
