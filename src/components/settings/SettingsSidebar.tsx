import {
  Palette,
  Search as SearchIcon,
  Power,
  Shield,
  Download,
  Database,
  Accessibility,
  Info,
  Sparkles,
  Cpu,
  Key,
  CreditCard,
  User,
  SpellCheck,
  RefreshCw,
  Film,
  Coins,
  Usb,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

interface SettingsSidebarProps {
  active: string;
  onChange: (id: string) => void;
}

interface Section {
  id: string;
  label: string;
  icon: LucideIcon;
  description: string;
}

export const SETTINGS_SECTIONS: Section[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette, description: 'Theme, accent, font, layout' },
  { id: 'profiles', label: 'Profiles', icon: User, description: 'Manage profiles and switching' },
  { id: 'search', label: 'Search engine', icon: SearchIcon, description: 'Default search and custom engines' },
  { id: 'startup', label: 'On startup', icon: Power, description: 'What opens when Chrome launches' },
  { id: 'privacy', label: 'Privacy and security', icon: Shield, description: 'Tracking, cookies, browsing data' },
  { id: 'languages', label: 'Languages', icon: SpellCheck, description: 'UI language, translate, spell check' },
  { id: 'passwords', label: 'Passwords', icon: Key, description: 'Save, manage, and autofill passwords' },
  { id: 'autofill', label: 'Autofill & Passkeys', icon: CreditCard, description: 'Addresses, payments, and passkeys' },
  { id: 'downloads', label: 'Downloads', icon: Download, description: 'Save location and prompts' },
  { id: 'import', label: 'Import data', icon: Database, description: 'Import from other browsers' },
  { id: 'performance', label: 'Performance', icon: Cpu, description: 'Tab sleep, memory caps, process model' },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility, description: 'Visual and motion preferences' },
  { id: 'web3', label: 'Web3 & Brave', icon: Coins, description: 'Rewards, wallet, and decentralized web' },
  { id: 'hardware', label: 'Hardware', icon: Usb, description: 'USB, Bluetooth, and Serial devices' },
  { id: 'system', label: 'System', icon: Power, description: 'Hardware and background behavior' },
  { id: 'sync', label: 'Sync & Devices', icon: RefreshCw, description: 'Multi-device data sync' },
  { id: 'media', label: 'Media & DRM', icon: Film, description: 'Media playback and content protection' },
  { id: 'reset', label: 'Reset settings', icon: RefreshCw, description: 'Restore settings to defaults' },
  { id: 'about', label: 'About Chrome', icon: Info, description: 'Version, updates, and legal' },
];

export function SettingsSidebar({ active, onChange }: SettingsSidebarProps) {
  return (
    <aside className="w-64 flex-none bg-surface-elevated/60 backdrop-blur-sm py-8 px-4 overflow-y-auto shadow-[inset_-10px_0_20px_-10px_rgba(0,0,0,0.03)] dark:shadow-[inset_-10px_0_20px_-10px_rgba(0,0,0,0.12)]">
      {/* Brand mark */}
      <div className="px-3 mb-8 flex items-center gap-2">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-accent-400 to-accent-700 inline-flex items-center justify-center text-white shadow-soft-sm">
          <Sparkles size={14} />
        </div>
        <div className="text-sm font-semibold tracking-tight text-text-primary">Settings</div>
      </div>

      <nav className="space-y-0.5">
        {SETTINGS_SECTIONS.map((s) => {
          const isActive = active === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onChange(s.id)}
              className={cn(
                'w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-3 text-sm',
                'transition-colors duration-150 ease-smooth relative',
                isActive
                  ? 'bg-accent-50 dark:bg-accent-900/40 text-accent-700 dark:text-accent-100 font-medium'
                  : 'text-text-primary hover:bg-surface-hover',
              )}
            >
              {isActive && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-accent-500" />
              )}
              <s.icon size={16} className={cn('flex-none', isActive ? 'text-accent-500' : 'text-text-secondary')} />
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
