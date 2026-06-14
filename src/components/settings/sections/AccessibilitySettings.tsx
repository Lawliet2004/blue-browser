import { useEffect, useState } from 'react';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { Select } from '@/components/shared/Select';

interface Props {
  searchQuery?: string;
}

export function AccessibilitySettings({ searchQuery = '' }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);
  const [caretBrowsing, setCaretBrowsing] = useState(false);

  useEffect(() => {
    window.bridge.getCaretBrowsing().then(setCaretBrowsing);
  }, []);

  const handleCaretToggle = async (v: boolean) => {
    await window.bridge.setCaretBrowsing(v);
    setCaretBrowsing(v);
  };

  return (
    <div className="space-y-8">
      <SettingsCard title="Navigation">
        <SettingsRow
          label="Caret browsing (F7)"
          description="Navigate pages using a text cursor. Useful for keyboard-only navigation."
          hideDivider
        >
          <Toggle checked={caretBrowsing} onChange={handleCaretToggle} />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Motion and visuals">
        <SettingsRow
          label="Reduce motion"
          description="Disables animations and transitions across the UI."
        >
          <Toggle checked={settings.reduceMotion} onChange={(v) => set('reduceMotion', v)} />
        </SettingsRow>
        <SettingsRow
          label="High contrast mode"
          description="Stronger borders and outlines for legibility."
        >
          <Toggle checked={settings.highContrast} onChange={(v) => set('highContrast', v)} />
        </SettingsRow>
        <SettingsRow
          label="Show tooltips"
          description="Display helpful hover tooltips for buttons and navigation items."
        >
          <Toggle checked={settings.showTooltips} onChange={(v) => set('showTooltips', v)} />
        </SettingsRow>
        <SettingsRow
          label="Cursor size"
          description="Change the size of the cursor in the browser UI."
          hideDivider
        >
          <div className="w-48">
            <Select
              value={settings.cursorSize || 'default'}
              onChange={(v) => set('cursorSize', v)}
              options={[
                { value: 'default', label: 'Default' },
                { value: 'medium', label: 'Medium' },
                { value: 'large', label: 'Large' },
                { value: 'xlarge', label: 'Extra Large' },
              ]}
              width="100%"
            />
          </div>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Captions">
        <SettingsRow
          label="Live caption"
          description="Automatic captions on audio and video (placeholder — not yet implemented)."
          hideDivider
        >
          <Toggle
            checked={settings.liveCaption}
            onChange={(v) => set('liveCaption', v)}
            disabled
          />
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
