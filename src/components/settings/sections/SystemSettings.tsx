import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/shared/Button';

export function SystemSettings() {
  const { settings, set } = useSettingsStore();

  return (
    <div className="space-y-8">
      <SettingsCard title="System">
        <SettingsRow
          label="Continue running background apps when Chrome is closed"
          description="Allows some apps and extensions to run in the background."
        >
          <Toggle
            checked={settings.backgroundAppsEnabled ?? true}
            onChange={(v) => set('backgroundAppsEnabled', v)}
          />
        </SettingsRow>

        <SettingsRow
          label="Use hardware acceleration when available"
          description="May improve performance on some websites."
        >
          <Toggle
            checked={settings.hardwareAccelerationEnabled ?? true}
            onChange={(v) => set('hardwareAccelerationEnabled', v)}
          />
        </SettingsRow>

        <SettingsRow
          label="Open your computer's proxy settings"
          description="Configure network proxy settings through your operating system."
          hideDivider
        >
          <Button variant="secondary" size="sm" onClick={() => window.bridge.openFolder('control panel')}>
            <ExternalLink size={14} className="mr-1.5" /> Open proxy settings
          </Button>
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
