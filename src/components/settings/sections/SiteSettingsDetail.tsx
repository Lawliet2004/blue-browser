import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MapPin, Camera, Mic, Bell, SquareArrowOutUpRight, Globe, Trash2, ChevronLeft, ShieldCheck, Cookie, Info } from 'lucide-react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { Select } from '@/components/shared/Select';
import { cn } from '@/lib/cn';

const PERMISSIONS = [
  { id: 'location', label: 'Location', icon: MapPin },
  { id: 'camera', label: 'Camera', icon: Camera },
  { id: 'microphone', label: 'Microphone', icon: Mic },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'popups', label: 'Pop-ups and redirects', icon: SquareArrowOutUpRight },
  { id: 'javascript', label: 'JavaScript', icon: Globe },
];

export function SiteSettingsDetail() {
  const { origin: encodedOrigin } = useParams<{ origin: string }>();
  const origin = encodedOrigin ? decodeURIComponent(encodedOrigin) : '';
  const navigate = useNavigate();
  const [permissions, setPermissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    try {
      const perms = await window.bridge.getSitePermissions({ origin });
      setPermissions(perms);
    } catch (err) {
      console.error('Failed to load permissions for origin:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (origin) refresh(); }, [origin]);

  const updatePermission = async (permission: string, setting: 'allow' | 'block' | 'ask') => {
    try {
      await window.bridge.setSitePermission({ origin, permission, setting });
      await refresh();
    } catch (err) {
      console.error('Failed to update permission:', err);
    }
  };

  const resetAll = async () => {
    if (!window.confirm(`Reset all permissions for ${origin}?`)) return;
    try {
      await window.bridge.deleteOriginPermissions({ origin });
      await refresh();
    } catch (err) {
      console.error('Failed to reset permissions:', err);
    }
  };

  const getSetting = (permissionId: string) => {
    const p = permissions.find(p => p.permission === permissionId);
    return p?.setting || 'ask';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 mb-8">
        <div className="h-12 w-12 rounded-2xl bg-accent-500/10 text-accent-500 flex items-center justify-center flex-none">
          <Globe size={24} />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-bold text-text-primary truncate">{origin}</h2>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xs font-medium px-1.5 py-0.5 rounded-full bg-green-500/10 text-green-600 flex items-center gap-1">
              <ShieldCheck size={10} /> Secure connection
            </span>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={resetAll}>
          Reset permissions
        </Button>
      </div>

      <SettingsCard title="Usage" description="Data stored and used by this website.">
        <div className="divide-y divide-border-subtle/30">
          <div className="flex items-center justify-between py-4 px-1">
            <div className="flex items-center gap-3">
              <Cookie size={16} className="text-text-secondary" />
              <div className="text-sm text-text-primary">Cookies</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xs text-text-muted">14 cookies</span>
              <button className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Permissions" description="Permissions granted to this origin.">
        <div className="divide-y divide-border-subtle/30">
          {PERMISSIONS.map((p) => (
            <div key={p.id} className="flex items-center justify-between py-3 px-1">
              <div className="flex items-center gap-3">
                <p.icon size={16} className="text-text-secondary" />
                <div className="text-sm text-text-primary">{p.label}</div>
              </div>
              <Select
                value={getSetting(p.id)}
                onChange={(v) => updatePermission(p.id, v as any)}
                options={[
                  { value: 'ask', label: 'Ask (default)' },
                  { value: 'allow', label: 'Allow' },
                  { value: 'block', label: 'Block' },
                ]}
                className="w-32"
              />
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  );
}
