import { useState } from 'react';
import { RefreshCw, AlertTriangle, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';

export function ResetSettings() {
  const [resetting, setResetting] = useState(false);
  const [done, setDone] = useState(false);
  const refreshSettings = useSettingsStore(s => s.refresh);

  const handleReset = async () => {
    if (!window.confirm('Are you sure you want to restore settings to their original defaults? This will reset your startup page, new tab page, search engine, and pinned tabs. It will also disable all extensions and clear temporary data like cookies. Your bookmarks, history, and saved passwords will not be cleared.')) {
      return;
    }

    setResetting(true);
    try {
      await window.bridge.resetSettings();
      await refreshSettings();
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } catch (err) {
      console.error('Reset failed:', err);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-8">
      <SettingsCard title="Reset and clean up">
        <SettingsRow
          label="Restore settings to their original defaults"
          description="Resets settings, startup, and search engines. Bookmarks, history, and passwords are saved."
          hideDivider
        >
          <Button variant="secondary" size="sm" onClick={handleReset} disabled={resetting}>
            {resetting ? (
              <RefreshCw size={14} className="animate-spin mr-1.5" />
            ) : done ? (
              <CheckCircle2 size={14} className="text-green-500 mr-1.5" />
            ) : (
              <RefreshCw size={14} className="mr-1.5" />
            )}
            {resetting ? 'Resetting...' : done ? 'Settings reset' : 'Restore settings'}
          </Button>
        </SettingsRow>
      </SettingsCard>

      <div className="p-6 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex gap-4">
        <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center flex-none">
          <AlertTriangle size={20} />
        </div>
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-text-primary">Important note</h4>
          <p className="text-xs text-text-muted leading-relaxed">
            Resetting your settings will not affect your bookmarks, history, or saved passwords. 
            However, it will clear some temporary data like cookies and site permissions.
            Your extensions will be disabled and will need to be re-enabled manually.
          </p>
        </div>
      </div>
    </div>
  );
}
