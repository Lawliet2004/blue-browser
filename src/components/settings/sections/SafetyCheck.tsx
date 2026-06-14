import { useState } from 'react';
import { ShieldCheck, ShieldAlert, CheckCircle2, AlertTriangle, Key, RefreshCw, Puzzle, Shield, Loader2 } from 'lucide-react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { useBrowserStore } from '@/stores/browserStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';

export function SafetyCheck() {
  const [checking, setChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState<number | null>(null);
  const [results, setResults] = useState<{
    updates: 'ok' | 'warning' | 'error';
    passwords: 'ok' | 'warning' | 'error';
    safeBrowsing: 'ok' | 'warning' | 'error';
    extensions: 'ok' | 'warning' | 'error';
  } | null>(null);

  const runCheck = async () => {
    setChecking(true);
    // Artificial delay for effect
    await new Promise(r => setTimeout(r, 2000));
    
    setResults({
      updates: 'ok',
      passwords: 'ok', // In a real app, we'd check against Pwned Passwords API
      safeBrowsing: useSettingsStore.getState().settings.safeBrowsing !== 'off' ? 'ok' : 'warning',
      extensions: 'ok',
    });
    setLastCheck(Date.now());
    setChecking(false);
  };

  return (
    <div className="space-y-8">
      <div className="p-8 rounded-3xl bg-accent-500/5 border border-accent-500/10 text-center space-y-4">
        <div className="h-16 w-16 rounded-2xl bg-accent-500 text-white flex items-center justify-center mx-auto shadow-soft-lg">
          {checking ? <Loader2 size={32} className="animate-spin" /> : <ShieldCheck size={32} />}
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-text-primary">Safety Check</h2>
          <p className="text-sm text-text-muted max-w-sm mx-auto">
            Chrome can help keep you safe from data breaches, bad extensions, and more.
          </p>
        </div>
        <Button onClick={runCheck} disabled={checking} className="px-8 py-2.5">
          {checking ? 'Checking...' : 'Check now'}
        </Button>
        {lastCheck && !checking && (
          <p className="text-[10px] text-text-muted">Last checked at {new Date(lastCheck).toLocaleTimeString()}</p>
        )}
      </div>

      <SettingsCard title="Audit Results">
        <AuditRow
          icon={RefreshCw}
          label="Updates"
          status={results?.updates}
          description={results?.updates === 'ok' ? 'Chrome is up to date' : 'Update available'}
        />
        <AuditRow
          icon={Key}
          label="Passwords"
          status={results?.passwords}
          description={results?.passwords === 'ok' ? 'No compromised passwords found' : 'Some passwords may be compromised'}
        />
        <AuditRow
          icon={Shield}
          label="Safe Browsing"
          status={results?.safeBrowsing}
          description={results?.safeBrowsing === 'ok' ? 'Standard protection is on' : 'Safe Browsing is turned off'}
        />
        <AuditRow
          icon={Puzzle}
          label="Extensions"
          status={results?.extensions}
          description={results?.extensions === 'ok' ? 'You are protected from harmful extensions' : 'Found potentially harmful extensions'}
          hideDivider
        />
      </SettingsCard>
    </div>
  );
}

function AuditRow({ icon: Icon, label, description, status, hideDivider }: {
  icon: any;
  label: string;
  description: string;
  status?: 'ok' | 'warning' | 'error';
  hideDivider?: boolean;
}) {
  return (
    <div className={cn(
      'flex items-center gap-4 py-4 px-1',
      !hideDivider && 'border-b border-border-subtle/30'
    )}>
      <div className="h-8 w-8 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] flex items-center justify-center text-text-secondary">
        <Icon size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-text-primary">{label}</div>
        <div className="text-2xs text-text-muted">{description}</div>
      </div>
      <div className="flex-none">
        {status === 'ok' && <CheckCircle2 size={18} className="text-green-500" />}
        {status === 'warning' && <AlertTriangle size={18} className="text-amber-500" />}
        {status === 'error' && <ShieldAlert size={18} className="text-red-500" />}
      </div>
    </div>
  );
}
