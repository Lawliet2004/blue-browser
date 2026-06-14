import { useEffect, useState } from 'react';
import { useSettingsStore } from '@/stores/settingsStore';
import { useBrowserStore } from '@/stores/browserStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { Button } from '@/components/shared/Button';
import { KeyRound, Eye, EyeOff, Trash2, Download, Upload, Loader2 } from 'lucide-react';
import type { PasswordEntry } from '@shared/tab-types';

interface Props {
  searchQuery?: string;
}

export function PasswordsSettings({ searchQuery = '' }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);

  const [passwordsList, setPasswordsList] = useState<PasswordEntry[]>([]);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<number, string>>({});
  const [visibleIds, setVisibleIds] = useState<Set<number>>(new Set());
  const [importing, setImporting] = useState(false);

  const openPasswordManager = () => {
    const activeTab = useBrowserStore.getState().tabs.find(
      (t) => t.id === useBrowserStore.getState().activeTabId,
    );
    if (activeTab) {
      window.bridge.navigate({ tabId: activeTab.id, url: 'chrome://passwords', windowId: '' });
      useBrowserStore.getState().updateTab(activeTab.id, {
        url: 'chrome://passwords',
        isInternal: true,
      });
    }
  };

  const loadPasswords = async () => {
    try {
      const list = await window.bridge.getAllPasswords();
      setPasswordsList(list);
    } catch (err) {
      console.error('Failed to get passwords:', err);
    }
  };

  useEffect(() => {
    loadPasswords();
  }, []);

  const toggleReveal = async (id: number) => {
    if (visibleIds.has(id)) {
      const next = new Set(visibleIds);
      next.delete(id);
      setVisibleIds(next);
    } else {
      if (!revealedPasswords[id]) {
        try {
          const auth = await window.bridge.authenticateOS('Authenticate to view your saved password');
          if (!auth.success) {
            console.warn('Authentication failed or cancelled');
            return;
          }
          const entry = await window.bridge.revealPassword(id);
          if (entry) {
            setRevealedPasswords((prev) => ({ ...prev, [id]: entry.password }));
          }
        } catch (err) {
          console.error('Failed to authenticate or reveal password:', err);
          return;
        }
      }
      const next = new Set(visibleIds);
      next.add(id);
      setVisibleIds(next);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await window.bridge.deletePassword(id);
      await loadPasswords();
    } catch (err) {
      console.error('Failed to delete password:', err);
    }
  };

  const handleExport = async () => {
    try {
      await window.bridge.passwordsExport();
    } catch (err) {
      console.error('Export failed:', err);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const result = await window.bridge.passwordsImport();
      if (result) {
        alert(`Successfully imported ${result.count} passwords.${result.errors.length > 0 ? `\n\nErrors:\n${result.errors.slice(0, 5).join('\n')}` : ''}`);
        await loadPasswords();
      }
    } catch (err) {
      console.error('Import failed:', err);
    } finally {
      setImporting(false);
    }
  };

  const q = searchQuery.toLowerCase();
  const filtered = q
    ? passwordsList.filter(
        (p) =>
          p.origin.toLowerCase().includes(q) ||
          p.usernameValue.toLowerCase().includes(q)
      )
    : passwordsList;

  return (
    <div className="space-y-8">
      <SettingsCard title="Password management">
        <SettingsRow
          label="Offer to save passwords"
          description="Prompt to save when you sign in to sites."
        >
          <Toggle
            checked={settings.passwordSaveEnabled}
            onChange={(v) => set('passwordSaveEnabled', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Auto sign-in"
          description="Automatically fill saved credentials on sites you visit."
        >
          <Toggle
            checked={settings.passwordAutoSignIn}
            onChange={(v) => set('passwordAutoSignIn', v)}
          />
        </SettingsRow>
        <div className="flex items-center gap-2 pt-2 px-4 pb-4">
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download size={12} className="mr-1.5" /> Export passwords
          </Button>
          <Button variant="secondary" size="sm" onClick={handleImport} disabled={importing}>
            {importing ? <Loader2 size={12} className="animate-spin mr-1.5" /> : <Upload size={12} className="mr-1.5" />}
            Import passwords
          </Button>
        </div>
      </SettingsCard>

      <SettingsCard title="Saved passwords">
        <div className="space-y-4">
          {filtered.length > 0 ? (
            <div className="border border-border-subtle rounded-xl overflow-hidden divide-y divide-border-subtle bg-surface-overlay">
              {filtered.map((entry) => {
                const isVisible = visibleIds.has(entry.id);
                const passwordVal = revealedPasswords[entry.id] || '••••••••';
                return (
                  <div key={entry.id} className="flex items-center justify-between p-4 hover:bg-surface-hover transition-colors">
                    <div className="min-w-0 flex-1 grid grid-cols-3 gap-4 items-center">
                      <div className="text-sm font-medium text-text-primary truncate">{entry.origin}</div>
                      <div className="text-sm text-text-secondary truncate">{entry.usernameValue}</div>
                      <div className="flex items-center gap-2 text-sm text-text-muted font-mono truncate">
                        <span>{isVisible ? passwordVal : '••••••••'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => toggleReveal(entry.id)}
                        className="p-2 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-lg transition-colors"
                        title={isVisible ? "Hide password" : "Show password"}
                      >
                        {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                      <button
                        onClick={() => handleDelete(entry.id)}
                        className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                        title="Delete password"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-6 text-2xs text-text-muted text-center border border-dashed border-border-subtle rounded-xl bg-surface-overlay">
              {q ? 'No matching passwords found.' : 'No saved passwords.'}
            </div>
          )}
        </div>
      </SettingsCard>

      <SettingsCard title="Security">
        <SettingsRow
          label="Warn on compromised passwords"
          description="Check if your passwords have been exposed in data breaches."
          hideDivider
        >
          <Toggle
            checked={settings.passwordCheckWarning}
            onChange={(v) => set('passwordCheckWarning', v)}
          />
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
