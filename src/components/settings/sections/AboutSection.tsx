import { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, Download, RotateCcw, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { cn } from '@/lib/cn';

type UpdateStatus = 'idle' | 'checking' | 'update-available' | 'update-not-available' | 'downloading' | 'downloaded' | 'error';

interface UpdateState {
  status: UpdateStatus;
  version?: string;
  percent?: number;
  error?: string;
}

export function AboutSection() {
  const reset = useSettingsStore((s) => s.reset);
  const [update, setUpdate] = useState<UpdateState>({ status: 'idle' });

  useEffect(() => {
    const off = window.bridge.onUpdateStatusChanged((e) => {
      setUpdate({ status: e.status, version: e.version, percent: e.percent, error: e.error });
    });
    return off;
  }, []);

  const handleCheck = () => {
    setUpdate({ status: 'checking' });
    window.bridge.checkForUpdates();
  };

  const handleDownload = () => {
    window.bridge.downloadUpdate();
  };

  const handleInstall = () => {
    window.bridge.installUpdate();
  };

  const statusConfig: Record<UpdateStatus, { label: string; icon: typeof CheckCircle; color: string; bg: string }> = {
    idle: { label: 'Checking disabled', icon: Sparkles, color: 'text-text-muted', bg: 'bg-black/[0.04] dark:bg-white/[0.04]' },
    checking: { label: 'Checking for updates...', icon: RefreshCw, color: 'text-text-secondary', bg: 'bg-black/[0.04] dark:bg-white/[0.04]' },
    'update-available': { label: 'Update available', icon: Download, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10' },
    'update-not-available': { label: 'Up to date', icon: CheckCircle, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10' },
    downloading: { label: 'Downloading update...', icon: Download, color: 'text-accent-600 dark:text-accent-400', bg: 'bg-accent-500/10' },
    downloaded: { label: 'Ready to install', icon: CheckCircle, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10' },
    error: { label: 'Update error', icon: AlertCircle, color: 'text-red-600 dark:text-red-400', bg: 'bg-red-500/10' },
  };

  const config = statusConfig[update.status];
  const StatusIcon = config.icon;

  return (
    <div className="space-y-8">
      <div className="text-center py-8">
        <div className="inline-flex h-16 w-16 rounded-2xl bg-gradient-to-br from-accent-300 via-accent-500 to-accent-700 items-center justify-center mb-4 shadow-soft-lg">
          <Sparkles size={28} className="text-white" />
        </div>
        <h2 className="text-2xl font-semibold">Chrome Clone</h2>
        <p className="text-2xs text-text-muted mt-1">Version 0.1.0 • Premium UI Edition</p>
        {update.version && update.status !== 'idle' && (
          <p className="text-2xs text-text-muted mt-0.5 font-mono">
            {update.status === 'update-available' ? `v${update.version} available` :
             update.status === 'downloaded' ? `v${update.version} downloaded` : ''}
          </p>
        )}
      </div>

      <SettingsCard title="Updates">
        <div className="p-4">
          <div className={cn(
            'flex items-center gap-4 p-4 rounded-2xl border transition',
            config.bg,
            update.status === 'error' ? 'border-red-500/20' :
            update.status === 'update-available' || update.status === 'downloaded' ? 'border-emerald-500/20' :
            'border-border-subtle/30'
          )}>
            <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl flex-none', config.bg)}>
              <StatusIcon size={20} className={cn(
                config.color,
                (update.status === 'checking' || update.status === 'downloading') && 'animate-spin'
              )} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={cn('text-sm font-medium', config.color)}>{config.label}</p>
              {update.percent !== undefined && update.status === 'downloading' && (
                <div className="mt-2">
                  <div className="h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-accent-500 transition duration-300 origin-left"
                      style={{ transform: `scaleX(${update.percent! / 100})` }}
                    />
                  </div>
                  <p className="text-[10px] text-text-muted mt-1">{Math.round(update.percent)}%</p>
                </div>
              )}
              {update.error && (
                <p className="text-xs text-red-500 mt-1">{update.error}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {update.status === 'checking' && (
                <Loader2 size={14} className="animate-spin text-text-muted" />
              )}
              {(update.status === 'idle' || update.status === 'update-not-available' || update.status === 'error') && (
                <Button variant="secondary" size="sm" onClick={handleCheck}>
                  <RefreshCw size={14} className="mr-1.5" /> Check for updates
                </Button>
              )}
              {update.status === 'update-available' && (
                <Button size="sm" onClick={handleDownload}>
                  <Download size={14} className="mr-1.5" /> Download
                </Button>
              )}
              {update.status === 'downloading' && (
                <span className="text-xs text-text-muted">Downloading...</span>
              )}
              {update.status === 'downloaded' && (
                <Button size="sm" onClick={handleInstall}>
                  <RotateCcw size={14} className="mr-1.5" /> Restart to update
                </Button>
              )}
            </div>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Build">
        <SettingsRow label="App version" hideDivider>
          <span className="text-2xs text-text-muted font-mono">0.1.0</span>
        </SettingsRow>
        <SettingsRow label="Electron">
          <span className="text-2xs text-text-muted font-mono">31.x</span>
        </SettingsRow>
        <SettingsRow label="Chromium engine">
          <span className="text-2xs text-text-muted font-mono">Latest stable</span>
        </SettingsRow>
        <SettingsRow label="Platform" hideDivider>
          <span className="text-2xs text-text-muted font-mono">{window.bridge.platform}</span>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Open Source & Credits">
        <div className="p-5 text-2xs text-text-secondary leading-relaxed space-y-4">
          <p>
            Chrome Clone is made possible by open source software and packages:
          </p>
          <div className="grid grid-cols-2 gap-2 font-mono text-3xs">
            <div>• Electron (MIT)</div>
            <div>• React (MIT)</div>
            <div>• Vite (MIT)</div>
            <div>• Tailwind CSS (MIT)</div>
            <div>• Zustand (MIT)</div>
            <div>• SQLite3 (Public Domain)</div>
            <div>• Lucide React (ISC)</div>
            <div>• Framer Motion (MIT)</div>
          </div>
          <p className="pt-2 border-t border-border-subtle/30">
            Special thanks to all contributors and the open source community for building the foundations of the web.
          </p>
        </div>
      </SettingsCard>

      <SettingsCard title="Reset">
        <SettingsRow
          label="Restore default settings"
          description="Reverts every preference back to factory defaults."
          hideDivider
        >
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              if (confirm('Reset every setting to defaults?')) {
                await reset();
              }
            }}
          >
            Reset
          </Button>
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
