import { useEffect, useState } from 'react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { RefreshCw, CheckCircle2, AlertCircle, LogIn, HardDrive, Smartphone, Monitor, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { SyncStatusResult, SyncDevice } from '@shared/ipc-types';

interface SyncStatus {
  signedIn: boolean;
  lastSynced: number | null;
  email: string | null;
}

export function SyncStatusPanel() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [rtStatus, setRtStatus] = useState<SyncStatusResult | null>(null);
  const [devices, setDevices] = useState<SyncDevice[]>([]);

  useEffect(() => {
    window.bridge.googleGetSyncStatus?.().then(setStatus).catch(console.error);
    window.bridge.getSyncStatus().then(setRtStatus).catch(console.error);
    window.bridge.getSyncDevices().then(setDevices).catch(console.error);
  }, []);

  const handleRevoke = async (id: string) => {
    await window.bridge.revokeSyncDevice(id);
    setDevices(prev => prev.filter(d => d.id !== id));
  };

  const handleSignIn = async () => {
    const acc = await window.bridge.googleSignIn?.();
    if (acc) {
      const newStatus = await window.bridge.googleGetSyncStatus?.();
      setStatus(newStatus || null);
    }
  };

  const handleSignOut = async () => {
    await window.bridge.googleSignOut?.();
    const newStatus = await window.bridge.googleGetSyncStatus?.();
    setStatus(newStatus || null);
  };

  const timeAgo = status?.lastSynced
    ? new Date(status.lastSynced).toLocaleString()
    : 'Never';

  return (
    <div className="max-w-3xl animate-in fade-in slide-in-from-bottom-2 duration-300">
      <h2 className="text-[22px] font-semibold text-text-primary mb-6 flex items-center gap-3">
        <RefreshCw size={24} className="text-accent-500" />
        Sync & Devices
      </h2>

      <div className="space-y-6">
        <SettingsCard
          title="Google Account Sync"
          description="Sync your bookmarks, history, passwords, and settings across all your devices securely."
        >
          {status?.signedIn ? (
            <div className="py-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="bg-green-500/10 text-green-500 p-2 rounded-full">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <div className="font-medium text-text-primary">Syncing to {status.email}</div>
                    <div className="text-sm text-text-muted">Last synced: {timeAgo}</div>
                  </div>
                </div>
                <button
                  onClick={handleSignOut}
                  className="px-4 py-2 bg-surface-hover text-text-primary font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  Turn off
                </button>
              </div>
            </div>
          ) : (
            <div className="py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-accent-500/10 text-accent-500 p-2 rounded-full">
                  <LogIn size={24} />
                </div>
                <div>
                  <div className="font-medium text-text-primary">Not signed in</div>
                  <div className="text-sm text-text-muted">Sign in to sync your data securely</div>
                </div>
              </div>
              <button
                onClick={handleSignIn}
                className="px-4 py-2 bg-accent-500 text-white font-medium rounded-lg hover:bg-accent-600 transition-colors shadow-soft-sm"
              >
                Turn on sync...
              </button>
            </div>
          )}
        </SettingsCard>

        <SettingsCard
          title="Real-time Synchronization"
          description="Instant propagation of tabs, settings, and clipboard across active devices."
        >
          <div className="py-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">WebSocket Status</div>
              <div className="flex items-center gap-2">
                <div className={cn(
                  "h-2 w-2 rounded-full",
                  rtStatus?.connectionState === 'connected' ? "bg-emerald-500" : "bg-text-muted"
                )} />
                <span className="text-xs text-text-muted capitalize">{rtStatus?.connectionState || 'Disconnected'}</span>
              </div>
            </div>
            {rtStatus?.error && (
              <div className="p-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.03] border border-border-subtle/30 text-[11px] text-text-muted flex gap-2 italic">
                <AlertCircle size={14} className="flex-none mt-0.5" />
                <span>{rtStatus.error}</span>
              </div>
            )}
          </div>
        </SettingsCard>

        <SettingsCard
          title="Syncing Devices"
          description="Manage other devices that are currently linked to your sync profile."
        >
          <div className="divide-y divide-border-subtle/20">
            {devices.map(device => (
              <div key={device.id} className="py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] text-text-secondary">
                    {device.type === 'desktop' ? <Monitor size={18} /> : <Smartphone size={18} />}
                  </div>
                  <div>
                    <div className="text-sm font-medium">{device.name} {device.isCurrent && <span className="text-[10px] text-accent-500 uppercase font-bold ml-1">(This Device)</span>}</div>
                    <div className="text-[10px] text-text-muted">Last seen: {new Date(device.lastSeen).toLocaleString()}</div>
                  </div>
                </div>
                {!device.isCurrent && (
                  <button 
                    onClick={() => handleRevoke(device.id)}
                    className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                    title="Revoke device"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </SettingsCard>

        <SettingsCard
          title="Sync Details"
          description="What is synced and how to manage it."
        >
          <SettingsRow label="Manage synced data">
            <button className="text-accent-500 font-medium hover:underline text-sm">
              Manage
            </button>
          </SettingsRow>
          <SettingsRow label="Encryption options">
            <button className="text-accent-500 font-medium hover:underline text-sm">
              Review
            </button>
          </SettingsRow>
        </SettingsCard>
      </div>
    </div>
  );
}
