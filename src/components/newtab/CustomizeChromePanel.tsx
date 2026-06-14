import { useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronRight,
  Image as ImageIcon,
  Moon,
  Monitor,
  Pipette,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { Toggle } from '@/components/shared/Toggle';
import { DEFAULT_SETTINGS, ACCENT_PRESETS } from '@shared/settings-types';
import { NTP_BACKGROUND_OPTIONS } from './NTPBackground';
import { cn } from '@/lib/cn';

interface CustomizeChromePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CustomizeChromePanel({ isOpen, onClose }: CustomizeChromePanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const settings = useSettingsStore((s) => s.settings);
  const setSetting = useSettingsStore((s) => s.set);
  const resetSettings = useSettingsStore((s) => s.reset);

  const cycleTheme = () => {
    const idx = NTP_BACKGROUND_OPTIONS.findIndex((o) => o.id === settings.ntpBackground);
    const next = NTP_BACKGROUND_OPTIONS[(idx + 1 + NTP_BACKGROUND_OPTIONS.length) % NTP_BACKGROUND_OPTIONS.length];
    void setSetting('ntpBackground', next.id);
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void setSetting('ntpBackground', `image:${reader.result}`);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const resetCustomizePage = async () => {
    await Promise.all([
      setSetting('theme', DEFAULT_SETTINGS.theme),
      setSetting('accentColor', DEFAULT_SETTINGS.accentColor),
      setSetting('ntpBackground', DEFAULT_SETTINGS.ntpBackground),
      setSetting('ntpShowShortcuts', DEFAULT_SETTINGS.ntpShowShortcuts),
      setSetting('ntpShortcutMode', DEFAULT_SETTINGS.ntpShortcutMode),
      setSetting('ntpShowCards', DEFAULT_SETTINGS.ntpShowCards),
      setSetting('ntpShowClock', DEFAULT_SETTINGS.ntpShowClock),
      setSetting('ntpShowDate', DEFAULT_SETTINGS.ntpShowDate),
      setSetting('ntpShowGreeting', DEFAULT_SETTINGS.ntpShowGreeting),
      setSetting('ntpShowRecentTabs', DEFAULT_SETTINGS.ntpShowRecentTabs),
      setSetting('ntpShowBookmarks', DEFAULT_SETTINGS.ntpShowBookmarks),
      setSetting('ntpShowReadingList', DEFAULT_SETTINGS.ntpShowReadingList),
      setSetting('ntpShowNotes', DEFAULT_SETTINGS.ntpShowNotes),
    ]);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-[80] bg-black/10 dark:bg-black/20"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            className="fixed right-0 top-0 bottom-0 z-[90] w-[456px] max-w-[100vw] bg-[#18343b] text-[#e9f5f7] shadow-2xl"
            aria-label="Customize Chrome"
          >
            <div className="flex h-full flex-col">
              <header className="flex h-12 shrink-0 items-center justify-between px-3">
                <h2 className="text-[16px] font-semibold">Customize Chrome</h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="grid h-9 w-9 place-items-center rounded-full text-[#d5e4e7] hover:bg-white/10"
                  aria-label="Close customize panel"
                >
                  <X size={21} />
                </button>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto rounded-tl-[20px] border-l border-[#0f2c33] bg-[#102f36] px-1 pb-4">
                <div className="space-y-3 px-3 py-3">
                  <PanelSection className="px-5 py-5">
                    <h3 className="mb-3 text-[16px] font-semibold">Appearance</h3>

                    <div className="rounded-[12px] bg-[#006071] p-5">
                      <div
                        className="h-[196px] rounded-[22px] border border-black/25 bg-cover bg-center shadow-[inset_0_-20px_30px_rgba(0,0,0,0.18)]"
                        style={previewStyle(settings.ntpBackground)}
                      />
                    </div>
                    <div className="py-4 text-center text-[13px] text-[#f0fbfd]">
                      {labelFor(settings.ntpBackground)}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileSelect}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        cycleTheme();
                      }}
                      className="flex h-12 w-full items-center justify-center gap-3 rounded-[10px] bg-[#006071] px-4 text-[14px] font-semibold text-white hover:bg-[#007286]"
                    >
                      <ImageIcon size={18} />
                      Change theme
                    </button>

                    <div className="my-5 h-px bg-white/12" />

                    <div className="grid grid-cols-3 rounded-full border border-[#78959b] p-0.5">
                      <ModeButton
                        active={settings.theme === 'light'}
                        onClick={() => void setSetting('theme', 'light')}
                        icon={<Sun size={19} />}
                        label="Light"
                      />
                      <ModeButton
                        active={settings.theme === 'dark'}
                        onClick={() => void setSetting('theme', 'dark')}
                        icon={<Moon size={19} />}
                        label="Dark"
                      />
                      <ModeButton
                        active={settings.theme === 'system'}
                        onClick={() => void setSetting('theme', 'system')}
                        icon={<Monitor size={19} />}
                        label="Device"
                      />
                    </div>

                    <div className="mt-5 grid grid-cols-4 gap-3">
                      {ACCENT_PRESETS.map((preset) => (
                        <ColorTile
                          key={preset.value}
                          name={preset.name}
                          color={preset.value}
                          active={settings.accentColor.toLowerCase() === preset.value.toLowerCase()}
                          onClick={() => void setSetting('accentColor', preset.value)}
                        />
                      ))}
                      <button
                        type="button"
                        onClick={() => void setSetting('accentColor', '#008ca8')}
                        className="relative grid aspect-square place-items-center rounded-[10px] bg-[#203f47] hover:bg-[#254a53]"
                        aria-label="Custom color"
                      >
                        <div className="grid h-[64px] w-[64px] place-items-center rounded-full bg-[#008ca8] text-white">
                          <Pipette size={25} />
                        </div>
                        {settings.accentColor.toLowerCase() === '#008ca8' && (
                          <CheckBadge />
                        )}
                      </button>
                    </div>

                    <div className="my-5 h-px bg-white/12" />

                    <SettingRow
                      label="Follow device colors"
                      control={
                        <Toggle
                          checked={settings.theme === 'system'}
                          onChange={(checked) => void setSetting('theme', checked ? 'system' : 'light')}
                          label="Follow device colors"
                        />
                      }
                    />

                    <button
                      type="button"
                      onClick={resetCustomizePage}
                      className="mt-5 flex w-full items-center justify-between rounded-[8px] py-2 text-left text-[14px] font-semibold hover:bg-white/6"
                    >
                      Reset to Defaults
                      <RotateCcw size={20} className="text-[#d8edf2]" />
                    </button>
                  </PanelSection>

                  <button
                    type="button"
                    className="flex h-16 w-full items-center justify-between rounded-[12px] bg-[#24464e] px-5 text-left hover:bg-[#2a5059]"
                  >
                    <span className="text-[16px] font-semibold">Toolbar</span>
                    <ChevronRight size={22} />
                  </button>

                  <PanelSection>
                    <h3 className="px-5 py-5 text-[16px] font-semibold">Shortcuts</h3>
                    <SettingRow
                      label="Show shortcuts"
                      className="bg-[#345760] px-5 py-2"
                      control={
                        <Toggle
                          checked={settings.ntpShowShortcuts}
                          onChange={(checked) => void setSetting('ntpShowShortcuts', checked)}
                          label="Show shortcuts"
                        />
                      }
                    />
                    <div className={cn('space-y-1 px-5 py-4', !settings.ntpShowShortcuts && 'opacity-50')}>
                      <ShortcutMode
                        title="My shortcuts"
                        description="Shortcuts are curated by you"
                        active={settings.ntpShortcutMode === 'custom'}
                        disabled={!settings.ntpShowShortcuts}
                        onClick={() => void setSetting('ntpShortcutMode', 'custom')}
                      />
                      <ShortcutMode
                        title="Most visited sites"
                        description="Shortcuts are suggested based on websites you visit often"
                        active={settings.ntpShortcutMode === 'mostVisited'}
                        disabled={!settings.ntpShowShortcuts}
                        onClick={() => void setSetting('ntpShortcutMode', 'mostVisited')}
                      />
                    </div>
                  </PanelSection>

                  <PanelSection>
                    <h3 className="px-5 py-5 text-[16px] font-semibold">Widgets</h3>
                    <SettingRow
                      label="Clock"
                      className="bg-[#345760] px-5 py-2"
                      control={
                        <Toggle
                          checked={settings.ntpShowClock}
                          onChange={(checked) => void setSetting('ntpShowClock', checked)}
                          label="Clock"
                        />
                      }
                    />
                    <SettingRow
                      label="Date"
                      className="bg-[#345760] px-5 py-2"
                      control={
                        <Toggle
                          checked={settings.ntpShowDate}
                          onChange={(checked) => void setSetting('ntpShowDate', checked)}
                          label="Date"
                        />
                      }
                    />
                    <SettingRow
                      label="Greeting"
                      className="bg-[#345760] px-5 py-2"
                      control={
                        <Toggle
                          checked={settings.ntpShowGreeting}
                          onChange={(checked) => void setSetting('ntpShowGreeting', checked)}
                          label="Greeting"
                        />
                      }
                    />
                    <SettingRow
                      label="Recent Tabs"
                      className="bg-[#345760] px-5 py-2"
                      control={
                        <Toggle
                          checked={settings.ntpShowRecentTabs}
                          onChange={(checked) => void setSetting('ntpShowRecentTabs', checked)}
                          label="Recent Tabs"
                        />
                      }
                    />
                    <SettingRow
                      label="Bookmarks"
                      className="bg-[#345760] px-5 py-2"
                      control={
                        <Toggle
                          checked={settings.ntpShowBookmarks}
                          onChange={(checked) => void setSetting('ntpShowBookmarks', checked)}
                          label="Bookmarks"
                        />
                      }
                    />
                    <SettingRow
                      label="Reading List"
                      className="px-5 pb-5"
                      control={
                        <Toggle
                          checked={settings.ntpShowReadingList}
                          onChange={(checked) => void setSetting('ntpShowReadingList', checked)}
                          label="Reading List"
                        />
                      }
                    />
                    <SettingRow
                      label="Notes"
                      className="px-5 pb-5"
                      control={
                        <Toggle
                          checked={settings.ntpShowNotes}
                          onChange={(checked) => void setSetting('ntpShowNotes', checked)}
                          label="Notes"
                        />
                      }
                    />
                  </PanelSection>

                  <button
                    type="button"
                    onClick={resetSettings}
                    className="w-full rounded-[10px] px-5 py-3 text-left text-[13px] font-semibold text-[#b8eaff] hover:bg-white/6"
                  >
                    Reset all browser settings
                  </button>
                </div>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function PanelSection({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <section className={cn('overflow-hidden rounded-[12px] bg-[#24464e]', className)}>
      {children}
    </section>
  );
}

function SettingRow({
  label,
  control,
  className,
}: {
  label: string;
  control: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4 text-[14px] font-semibold', className)}>
      <span>{label}</span>
      {control}
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-12 items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition-colors',
        active ? 'bg-[#86e4ff] text-[#003845]' : 'text-[#d5e4e7] hover:bg-white/8',
      )}
    >
      {active ? <Check size={18} /> : icon}
      {label}
    </button>
  );
}

function ColorTile({
  name,
  color,
  active,
  onClick,
}: {
  name: string;
  color: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative grid aspect-square place-items-center rounded-[10px] bg-[#203f47] hover:bg-[#254a53]"
      aria-label={name}
      title={name}
    >
      <div className="h-[64px] w-[64px] overflow-hidden rounded-full bg-[#9db5bd]">
        <div className="grid h-full w-full grid-cols-2 grid-rows-2">
          <div style={{ backgroundColor: color }} />
          <div style={{ backgroundColor: shade(color, -34) }} />
          <div style={{ backgroundColor: shade(color, 55) }} />
          <div style={{ backgroundColor: '#9aa8aa' }} />
        </div>
      </div>
      {active && <CheckBadge />}
    </button>
  );
}

function CheckBadge() {
  return (
    <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#86e4ff] text-[#003845]">
      <Check size={17} strokeWidth={2.5} />
    </span>
  );
}

function ShortcutMode({
  title,
  description,
  active,
  disabled,
  onClick,
}: {
  title: string;
  description: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center justify-between gap-4 rounded-[8px] px-4 py-2 text-left hover:bg-white/6 disabled:pointer-events-none"
    >
      <span>
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="mt-1 block text-[14px] leading-5 text-[#d5e4e7]">{description}</span>
      </span>
      <span
        className={cn(
          'grid h-5 w-5 shrink-0 place-items-center rounded-full border-2',
          active ? 'border-[#8ab4f8]' : 'border-[#a8b8bc]',
        )}
      >
        {active && <span className="h-2.5 w-2.5 rounded-full bg-[#8ab4f8]" />}
      </span>
    </button>
  );
}

function previewStyle(variant: string): React.CSSProperties {
  if (variant.startsWith('image:')) {
    return {
      backgroundImage: `url(${variant.slice(6)})`,
    };
  }

  if (variant.startsWith('#')) {
    return { backgroundColor: variant };
  }

  const gradients: Record<string, string> = {
    default: 'linear-gradient(135deg, #12c7dc 0%, #04a8bc 48%, #077587 100%)',
    'gradient-1': 'linear-gradient(135deg, #fef9d7 0%, #d299c2 100%)',
    'gradient-2': 'linear-gradient(135deg, #a1c4fd 0%, #c2e9fb 100%)',
    'gradient-3': 'linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)',
    'gradient-4': 'linear-gradient(135deg, #84fab0 0%, #8fd3f4 100%)',
    'gradient-5': 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)',
    'gradient-6': 'linear-gradient(135deg, #1e3a8a 0%, #312e81 50%, #4c1d95 100%)',
    'gradient-7': 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    'gradient-8': 'linear-gradient(135deg, #134e4a 0%, #064e3b 100%)',
    'gradient-9': 'linear-gradient(135deg, #0f0c20 0%, #15102a 40%, #2b1055 75%, #591a75 100%)',
    'gradient-10': 'linear-gradient(135deg, #0b132b 0%, #1c2541 50%, #3a506b 100%)',
    'gradient-11': 'linear-gradient(135deg, #ff7e5f 0%, #feb47b 100%)',
    'gradient-12': 'linear-gradient(135deg, #2b5876 0%, #4e4376 100%)',
  };
  return { background: gradients[variant] || gradients.default };
}

function labelFor(variant: string): string {
  if (!variant || variant === 'default') return 'Coral reefs, Coral Sea';
  if (variant.startsWith('image:')) return 'Custom image';
  if (variant.startsWith('#')) return 'Custom color';
  const opt = NTP_BACKGROUND_OPTIONS.find((o) => o.id === variant);
  return opt?.label ?? 'Custom theme';
}

function shade(hex: string, amount: number): string {
  const value = hex.replace('#', '');
  const num = Number.parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16);
  const clamp = (n: number) => Math.max(0, Math.min(255, n));
  const r = clamp((num >> 16) + amount);
  const g = clamp(((num >> 8) & 0xff) + amount);
  const b = clamp((num & 0xff) + amount);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
