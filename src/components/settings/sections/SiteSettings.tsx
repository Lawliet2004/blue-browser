import { useState, useEffect } from 'react';
import { MapPin, Camera, Mic, Bell, SquareArrowOutUpRight, ChevronRight, Globe, Lock, Shield, Eye, Cookie } from 'lucide-react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Select } from '@/components/shared/Select';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';
import { useNavigate } from 'react-router-dom';

const PERMISSIONS = [
  { id: 'location', label: 'Location', icon: MapPin, description: 'Sites usually ask before accessing your location' },
  { id: 'camera', label: 'Camera', icon: Camera, description: 'Sites usually ask before using your camera' },
  { id: 'microphone', label: 'Microphone', icon: Mic, description: 'Sites usually ask before using your microphone' },
  { id: 'notifications', label: 'Notifications', icon: Bell, description: 'Sites usually ask before sending notifications' },
  { id: 'popups', label: 'Pop-ups and redirects', icon: SquareArrowOutUpRight, description: 'Blocked by default' },
];

const CONTENT_SETTINGS = [
  { id: 'cookies', label: 'Cookies and site data', icon: Cookie, description: 'Third-party cookies are blocked in Incognito' },
  { id: 'javascript', label: 'JavaScript', icon: Globe, description: 'Allowed by default' },
];

export function SiteSettings({ searchQuery = '' }: { searchQuery?: string }) {
  const navigate = useNavigate();
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);

  const filteredPermissions = PERMISSIONS.filter(p => 
    p.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-text-primary">Recent activity</h2>
        <p className="text-2xs text-text-muted">Origins that recently requested permissions will appear here.</p>
        <div className="p-4 text-center border border-dashed border-border-subtle/40 rounded-xl text-[10px] text-text-muted italic">
          No recent activity
        </div>
      </div>

      <SettingsCard title="Permissions" description="Control what information websites can use and what content they can show you.">
        {filteredPermissions.map((p, idx) => (
          <PermissionRow
            key={p.id}
            icon={p.icon}
            label={p.label}
            description={p.description}
            onClick={() => navigate(`/privacy/site-settings/${p.id}`)}
            hideDivider={idx === filteredPermissions.length - 1}
          />
        ))}
      </SettingsCard>

      <SettingsCard title="Content">
        {CONTENT_SETTINGS.map((p, idx) => (
          <PermissionRow
            key={p.id}
            icon={p.icon}
            label={p.label}
            description={p.description}
            onClick={() => navigate(`/privacy/site-settings/${p.id}`)}
            hideDivider={idx === CONTENT_SETTINGS.length - 1}
          />
        ))}
      </SettingsCard>

      <button
        onClick={() => navigate('/privacy/site-settings/all')}
        className="w-full p-4 flex items-center justify-between rounded-xl bg-surface-elevated hover:bg-surface-hover transition-colors shadow-soft-sm border border-border-subtle/20 group"
      >
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-accent-500/10 text-accent-500 flex items-center justify-center">
            <Globe size={16} />
          </div>
          <div className="text-left">
            <div className="text-sm font-medium text-text-primary">View all sites</div>
            <div className="text-[10px] text-text-muted">Manage permissions and data stored across all sites</div>
          </div>
        </div>
        <ChevronRight size={16} className="text-text-muted transition-transform group-hover:translate-x-0.5" />
      </button>
    </div>
  );
}

function PermissionRow({ icon: Icon, label, description, onClick, hideDivider }: {
  icon: any;
  label: string;
  description: string;
  onClick: () => void;
  hideDivider?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-4 py-4 px-1 text-left hover:bg-black/[0.01] dark:hover:bg-white/[0.01] transition-colors group',
        !hideDivider && 'border-b border-border-subtle/30'
      )}
    >
      <div className="h-8 w-8 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] flex items-center justify-center text-text-secondary">
        <Icon size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-text-primary">{label}</div>
        <div className="text-2xs text-text-muted truncate">{description}</div>
      </div>
      <ChevronRight size={14} className="text-text-muted opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-0.5" />
    </button>
  );
}
