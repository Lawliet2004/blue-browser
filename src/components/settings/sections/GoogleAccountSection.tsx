import { useEffect, useState, useCallback } from 'react';
import { User, LogOut, LogIn, RefreshCw, CheckCircle2, AlertCircle, Loader2, ExternalLink, Settings2, Globe, Shield, CreditCard, Palette, Key, Database } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Toggle } from '@/components/shared/Toggle';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { cn } from '@/lib/cn';

interface GoogleAccount {
  id: string;
  email: string;
  name: string;
  avatar: string;
}

interface SyncStatus {
  signedIn: boolean;
  lastSynced: number | null;
  email: string | null;
}

export function GoogleAccountSection() {
  const { settings, set } = useSettingsStore();
  const [account, setAccount] = useState<GoogleAccount | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [acc, status] = await Promise.all([
        window.bridge.googleGetAccount(),
        window.bridge.googleGetSyncStatus(),
      ]);
      setAccount(acc);
      setSyncStatus(status);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError('');
    try {
      const result = await window.bridge.googleSignIn();
      if (result) {
        setAccount(result);
        setSyncStatus({ signedIn: true, lastSynced: null, email: result.email });
      }
    } catch (err: any) {
      if (err.message !== 'user-closed') {
        setError(err.message || 'Sign in failed');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await window.bridge.googleSignOut();
      setAccount(null);
      setSyncStatus({ signedIn: false, lastSynced: null, email: null });
    } catch { /* ignore */ }
  };

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-surface-elevated border border-border-subtle/50">
        <div className="flex items-start gap-4">
          {account ? (
            <div className="h-12 w-12 rounded-full overflow-hidden bg-black/[0.04] dark:bg-white/[0.06] ring-2 ring-accent-500/20 flex-none">
              {account.avatar ? (
                <img src={account.avatar} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-lg font-semibold text-accent-500">
                  {account.name.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
          ) : (
            <div className="h-12 w-12 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center flex-none ring-1 ring-black/5 dark:ring-white/5">
              <User size={22} className="text-text-secondary opacity-50" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            {account ? (
              <>
                <h3 className="text-sm font-semibold text-text-primary">{account.name}</h3>
                <p className="text-xs text-text-muted">{account.email}</p>
                {syncStatus?.lastSynced && (
                  <p className="text-[11px] text-text-muted mt-1 flex items-center gap-1">
                    <CheckCircle2 size={11} className="text-green-500" />
                    Last synced: {formatDate(syncStatus.lastSynced)}
                  </p>
                )}
              </>
            ) : (
              <>
                <h3 className="text-sm font-semibold text-text-primary">Google Account</h3>
                <p className="text-xs text-text-muted mt-0.5">Sign in to sync your bookmarks, history, passwords, and settings</p>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 mt-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={12} />
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 mt-4 pt-4 border-t border-border-subtle/20">
          {account ? (
            <>
              <Button variant="secondary" size="sm" onClick={handleSignOut}>
                <LogOut size={12} className="mr-1.5" /> Sign out
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={handleSignIn} disabled={signingIn}>
              {signingIn ? (
                <><Loader2 size={12} className="animate-spin mr-1.5" /> Signing in...</>
              ) : (
                <><LogIn size={12} className="mr-1.5" /> Sign in to Google</>
              )}
            </Button>
          )}
        </div>
      </div>

      {account && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-500">
          <SettingsCard title="Sync" description="Manage what data is synced with your Google account.">
            <SettingsRow
              label="Sync everything"
              description="Keep all your data synced across devices."
            >
              <Toggle
                checked={settings.syncEverything}
                onChange={(v) => {
                  set('syncEverything', v);
                  if (v) {
                    set('syncBookmarks', true);
                    set('syncHistory', true);
                    set('syncPasswords', true);
                    set('syncSettings', true);
                    set('syncExtensions', true);
                    set('syncThemes', true);
                    set('syncTabs', true);
                  }
                }}
              />
            </SettingsRow>

            {!settings.syncEverything && (
              <div className="mt-2 pl-4 border-l-2 border-accent-500/20 space-y-1 animate-in fade-in duration-300">
                <SyncItem label="Bookmarks" icon={Globe} checked={settings.syncBookmarks} onChange={(v) => set('syncBookmarks', v)} />
                <SyncItem label="History" icon={RefreshCw} checked={settings.syncHistory} onChange={(v) => set('syncHistory', v)} />
                <SyncItem label="Passwords" icon={Key} checked={settings.syncPasswords} onChange={(v) => set('syncPasswords', v)} />
                <SyncItem label="Settings" icon={Settings2} checked={settings.syncSettings} onChange={(v) => set('syncSettings', v)} />
                <SyncItem label="Extensions" icon={Database} checked={settings.syncExtensions} onChange={(v) => set('syncExtensions', v)} />
                <SyncItem label="Themes" icon={Palette} checked={settings.syncThemes} onChange={(v) => set('syncThemes', v)} />
                <SyncItem label="Open Tabs" icon={Shield} checked={settings.syncTabs} onChange={(v) => set('syncTabs', v)} />
              </div>
            )}
          </SettingsCard>
        </div>
      )}
    </div>
  );
}

function SyncItem({ label, icon: Icon, checked, onChange }: { label: string, icon: any, checked: boolean, onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between py-2 px-3 hover:bg-black/[0.015] dark:hover:bg-white/[0.015] rounded-lg transition-colors">
      <div className="flex items-center gap-3">
        <Icon size={14} className="text-text-secondary" />
        <span className="text-sm text-text-primary">{label}</span>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}
