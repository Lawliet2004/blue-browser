import { Folder } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { Button } from '@/components/shared/Button';

interface Props {
  searchQuery?: string;
}

export function DownloadsSettings({ searchQuery = '' }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);

  const pickLocation = async () => {
    const picked = await window.bridge.pickDownloadLocation();
    if (picked) set('downloadLocation', picked);
  };

  return (
    <div className="space-y-8">
      <SettingsCard title="Downloads">
        <SettingsRow label="Location" description={settings.downloadLocation || 'Default downloads folder'}>
          <Button variant="secondary" size="sm" onClick={pickLocation}>
            <Folder size={14} /> Change
          </Button>
        </SettingsRow>
        <SettingsRow
          label="Ask where to save each file before downloading"
          description="A file picker appears for every download."
        >
          <Toggle checked={settings.askWhereToSave} onChange={(v) => set('askWhereToSave', v)} />
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
