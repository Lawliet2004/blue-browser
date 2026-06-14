import { Sun, Moon, Monitor, Check, PanelLeft, LayoutList } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { ACCENT_PRESETS, type ThemeMode, type FontFamily, type FontSize, type TabStyle, type TabLayout } from '@shared/settings-types';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { Slider } from '@/components/shared/Slider';
import { Select } from '@/components/shared/Select';
import { NTP_BACKGROUND_OPTIONS } from '@/components/newtab/NTPBackground';
import { cn } from '@/lib/cn';

interface Props {
  searchQuery?: string;
}

export function AppearanceSettings({ searchQuery = '' }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);
  const q = searchQuery.toLowerCase();
  const matches = (...keywords: string[]) => !q || keywords.some((k) => k.toLowerCase().includes(q));

  return (
    <div className="space-y-8">
      {/* Theme */}
      {matches('theme', 'dark', 'light', 'system') && (
        <SettingsCard title="Theme" description="Choose how Chrome looks to you.">
          <div className="py-4 grid grid-cols-3 gap-3">
            <ThemeCard mode="light" current={settings.theme} onSelect={(t) => set('theme', t)} />
            <ThemeCard mode="dark" current={settings.theme} onSelect={(t) => set('theme', t)} />
            <ThemeCard mode="system" current={settings.theme} onSelect={(t) => set('theme', t)} />
          </div>
        </SettingsCard>
      )}

      {/* Accent color */}
      {matches('accent', 'color') && (
        <SettingsCard title="Accent color" description="Used for highlights, focus rings and the bookmark star.">
          <div className="py-5 flex items-center gap-3 flex-wrap">
            {ACCENT_PRESETS.map((preset) => {
              const active = settings.accentColor.toLowerCase() === preset.value.toLowerCase();
              return (
                <button
                  key={preset.value}
                  onClick={() => set('accentColor', preset.value)}
                  className={cn(
                    'h-10 w-10 rounded-xl flex items-center justify-center',
                    'transition duration-150',
                    active
                      ? 'ring-2 ring-offset-2 ring-offset-surface-elevated scale-110'
                      : 'hover:scale-105',
                  )}
                  style={{ background: preset.value, ...(active ? { boxShadow: `0 0 0 2px ${preset.value}` } : {}) }}
                  title={preset.name}
                >
                  {active && <Check size={14} className="text-white" />}
                </button>
              );
            })}
            {/* Custom color input */}
            <label className="h-10 w-10 rounded-xl border border-dashed border-border-default
              text-2xs text-text-muted inline-flex items-center justify-center cursor-pointer
              hover:bg-surface-hover transition-colors relative overflow-hidden"
              title="Custom color">
              <input
                type="color"
                value={settings.accentColor}
                onChange={(e) => set('accentColor', e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              +
            </label>
          </div>
        </SettingsCard>
      )}

      {/* Font + Layout */}
      <SettingsCard title="Font and layout">
        {matches('font', 'family') && (
          <SettingsRow label="Font family" description="Used throughout the browser UI.">
            <Select
              value={settings.fontFamily}
              onChange={(v) => set('fontFamily', v as FontFamily)}
              width={180}
              options={[
                { value: 'inter', label: 'Inter (default)' },
                { value: 'system', label: 'System' },
                { value: 'serif', label: 'Serif' },
                { value: 'mono', label: 'Monospace' },
              ]}
            />
          </SettingsRow>
        )}

        {matches('font size', 'text size') && (
          <SettingsRow label="Font size" description="Live preview across the UI.">
            <Select
              value={settings.fontSize}
              onChange={(v) => set('fontSize', v as FontSize)}
              width={180}
              options={[
                { value: 'small', label: 'Small' },
                { value: 'medium', label: 'Medium (default)' },
                { value: 'large', label: 'Large' },
                { value: 'xlarge', label: 'Very Large' },
              ]}
            />
          </SettingsRow>
        )}

        {matches('zoom', 'page zoom') && (
          <SettingsRow label="Page zoom" description="Default zoom for all sites.">
            <div className="w-64">
              <Slider
                value={settings.pageZoom * 100}
                onChange={(v) => set('pageZoom', v / 100)}
                min={50}
                max={200}
                step={5}
                formatValue={(v) => `${v}%`}
              />
            </div>
          </SettingsRow>
        )}

        {matches('tab style', 'tabs') && (
          <SettingsRow label="Tab style" description="Visual style for the tab strip.">
            <Select
              value={settings.tabStyle}
              onChange={(v) => set('tabStyle', v as TabStyle)}
              width={180}
              options={[
                { value: 'default', label: 'Default' },
                { value: 'compact', label: 'Compact' },
                { value: 'rounded', label: 'Rounded' },
              ]}
            />
          </SettingsRow>
        )}

        {matches('tab layout', 'vertical', 'horizontal', 'sidebar') && (
          <SettingsRow label="Tab layout" description="Choose horizontal (top) or vertical (sidebar) tab placement.">
            <div className="flex gap-2">
              <TabLayoutCard
                layout="horizontal"
                current={settings.tabLayout}
                onSelect={(l) => set('tabLayout', l)}
              />
              <TabLayoutCard
                layout="vertical"
                current={settings.tabLayout}
                onSelect={(l) => set('tabLayout', l)}
              />
            </div>
          </SettingsRow>
        )}

        {matches('bookmarks bar') && (
          <SettingsRow label="Show bookmarks bar" description="Below the address bar.">
            <Toggle
              checked={settings.showBookmarksBar}
              onChange={(v) => set('showBookmarksBar', v)}
            />
          </SettingsRow>
        )}

        {matches('home button') && (
          <SettingsRow label="Show home button" description="Shows a home icon in the toolbar.">
            <Toggle checked={settings.showHomeButton} onChange={(v) => set('showHomeButton', v)} />
          </SettingsRow>
        )}
      </SettingsCard>

      {/* Glass Effect settings */}
      {matches('glass', 'blur', 'opacity', 'effects') && (
        <SettingsCard title="Glass effect" description="Adjust backdrop-blur and background opacity globally.">
          <SettingsRow label="Blur amount" description="Strength of the glass transparency filter.">
            <div className="w-64">
              <Slider
                value={settings.shellBlurAmount ?? 12}
                onChange={(v) => set('shellBlurAmount', v)}
                min={0}
                max={20}
                step={1}
                formatValue={(v) => `${v}px`}
              />
            </div>
          </SettingsRow>
          <SettingsRow label="Opacity" description="Opacity level of the shell surface.">
            <div className="w-64">
              <Slider
                value={settings.shellOpacity ?? 95}
                onChange={(v) => set('shellOpacity', v)}
                min={70}
                max={100}
                step={1}
                formatValue={(v) => `${v}%`}
              />
            </div>
          </SettingsRow>
        </SettingsCard>
      )}

      {/* New Tab Page background */}
      {matches('background', 'new tab', 'wallpaper') && (
        <SettingsCard title="New tab page background" description="Pick a gradient or use a solid color.">
          <div className="py-5 grid grid-cols-3 gap-3">
            {NTP_BACKGROUND_OPTIONS.map((opt) => {
              const active = settings.ntpBackground === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => set('ntpBackground', opt.id)}
                  className={cn(
                    'group relative aspect-video rounded-xl overflow-hidden',
                    'transition duration-150 hover:scale-[1.02]',
                    active ? 'ring-2 ring-accent-500 ring-offset-2 ring-offset-surface-elevated' : 'border border-border-subtle/60',
                  )}
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        opt.id === 'default'
                          ? 'rgb(var(--surface))'
                          : gradientCss(opt.id),
                    }}
                  />
                  {active && (
                    <div className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-accent-500 inline-flex items-center justify-center">
                      <Check size={12} className="text-white" />
                    </div>
                  )}
                  <div className="absolute bottom-1.5 left-2 text-2xs font-medium text-white/95 drop-shadow">
                    {opt.label}
                  </div>
                </button>
              );
            })}
          </div>
        </SettingsCard>
      )}
    </div>
  );
}

function ThemeCard({
  mode,
  current,
  onSelect,
}: {
  mode: ThemeMode;
  current: ThemeMode;
  onSelect: (m: ThemeMode) => void;
}) {
  const Icon = mode === 'light' ? Sun : mode === 'dark' ? Moon : Monitor;
  const isActive = current === mode;
  const swatch =
    mode === 'light'
      ? 'bg-white border-zinc-200'
      : mode === 'dark'
      ? 'bg-zinc-900 border-zinc-700'
      : 'bg-gradient-to-br from-white via-white to-zinc-900 border-zinc-300';

  return (
    <button
      onClick={() => onSelect(mode)}
      className={cn(
        'relative p-4 rounded-xl border transition duration-150 text-left',
        'hover:shadow-soft-md',
        isActive
          ? 'border-accent-500 ring-2 ring-accent-500/30 bg-accent-50/50 dark:bg-accent-900/30'
          : 'border-border-subtle bg-surface-overlay',
      )}
    >
      <div className={cn('h-16 rounded-lg border mb-3', swatch)} />
      <div className="flex items-center gap-2">
        <Icon size={14} className={cn(isActive ? 'text-accent-500' : 'text-text-secondary')} />
        <span className="text-sm font-medium capitalize">{mode}</span>
        {isActive && <Check size={14} className="ml-auto text-accent-500" />}
      </div>
    </button>
  );
}
function TabLayoutCard({
  layout,
  current,
  onSelect,
}: {
  layout: TabLayout;
  current: TabLayout;
  onSelect: (l: TabLayout) => void;
}) {
  const isActive = current === layout;
  const Icon = layout === 'horizontal' ? LayoutList : PanelLeft;

  return (
    <button
      onClick={() => onSelect(layout)}
      className={cn(
        'relative px-3 py-2.5 rounded-xl border transition duration-150 text-left',
        'hover:shadow-soft-md min-w-[100px]',
        isActive
          ? 'border-accent-500 ring-2 ring-accent-500/30 bg-accent-50/50 dark:bg-accent-900/30'
          : 'border-border-subtle bg-surface-overlay',
      )}
    >
      {/* Mini preview */}
      <div className={cn(
        'h-10 rounded-lg border mb-2 flex overflow-hidden',
        isActive ? 'border-accent-300 dark:border-accent-700' : 'border-border-subtle',
      )}>
        {layout === 'vertical' ? (
          <>
            <div className={cn(
              'w-5 border-r flex flex-col gap-0.5 p-0.5',
              isActive ? 'bg-accent-100/50 dark:bg-accent-900/50 border-accent-300 dark:border-accent-700' : 'bg-surface-hover border-border-subtle',
            )}>
              <div className="h-1 rounded-full bg-current opacity-30" />
              <div className="h-1 rounded-full bg-current opacity-50" />
              <div className="h-1 rounded-full bg-current opacity-30" />
            </div>
            <div className="flex-1 bg-surface" />
          </>
        ) : (
          <div className="flex-1 flex flex-col">
            <div className={cn(
              'h-2.5 border-b flex gap-0.5 p-0.5',
              isActive ? 'bg-accent-100/50 dark:bg-accent-900/50 border-accent-300 dark:border-accent-700' : 'bg-surface-hover border-border-subtle',
            )}>
              <div className="w-3 h-1 rounded-sm bg-current opacity-30" />
              <div className="w-3 h-1 rounded-sm bg-current opacity-50" />
              <div className="w-3 h-1 rounded-sm bg-current opacity-30" />
            </div>
            <div className="flex-1 bg-surface" />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <Icon size={12} className={cn(isActive ? 'text-accent-500' : 'text-text-secondary')} />
        <span className="text-xs font-medium capitalize">{layout}</span>
        {isActive && <Check size={12} className="ml-auto text-accent-500" />}
      </div>
    </button>
  );
}

function gradientCss(id: string): string {
  const map: Record<string, string> = {
    'gradient-1': 'linear-gradient(135deg, #fef9d7, #d299c2)',
    'gradient-2': 'linear-gradient(135deg, #a1c4fd, #c2e9fb)',
    'gradient-3': 'linear-gradient(135deg, #fbc2eb, #a6c1ee)',
    'gradient-4': 'linear-gradient(135deg, #84fab0, #8fd3f4)',
    'gradient-5': 'linear-gradient(135deg, #ffecd2, #fcb69f)',
    'gradient-6': 'linear-gradient(135deg, #1e3a8a, #4c1d95)',
    'gradient-7': 'linear-gradient(135deg, #0f172a, #1e293b)',
    'gradient-8': 'linear-gradient(135deg, #134e4a, #064e3b)',
  };
  return map[id] || 'transparent';
}
