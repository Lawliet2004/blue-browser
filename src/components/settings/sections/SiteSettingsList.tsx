import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MapPin, Camera, Mic, Bell, SquareArrowOutUpRight, Globe, Trash2, ChevronRight, Info } from 'lucide-react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { Select } from '@/components/shared/Select';
import { cn } from '@/lib/cn';

const PERMISSION_META: Record<string, { label: string, icon: any, description: string, defaultSetting: string }> = {
  location: { label: 'Location', icon: MapPin, description: 'Sites usually ask before accessing your location', defaultSetting: 'ask' },
  camera: { label: 'Camera', icon: Camera, description: 'Sites usually ask before using your camera', defaultSetting: 'ask' },
  microphone: { label: 'Microphone', icon: Mic, description: 'Sites usually ask before using your microphone', defaultSetting: 'ask' },
  notifications: { label: 'Notifications', icon: Bell, description: 'Sites usually ask before sending notifications', defaultSetting: 'ask' },
  popups: { label: 'Pop-ups and redirects', icon: SquareArrowOutUpRight, description: 'Blocked by default', defaultSetting: 'block' },
  javascript: { label: 'JavaScript', icon: Globe, description: 'Allowed by default', defaultSetting: 'allow' },
};

export function SiteSettingsList() {
  const { permissionId } = useParams<{ permissionId: string }>();
  const navigate = useNavigate();
  const [allPermissions, setAllPermissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const meta = permissionId ? PERMISSION_META[permissionId] : null;

  const refresh = async () => {
    setLoading(true);
    try {
      const perms = await window.bridge.getAllSitePermissions();
      setAllPermissions(perms);
    } catch (err) {
      console.error('Failed to load permissions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const permissionSites = useMemo(() => {
    return allPermissions.filter(p => p.permission === permissionId);
  }, [allPermissions, permissionId]);

  const removePermission = async (origin: string) => {
    try {
      await window.bridge.setSitePermission({ origin, permission: permissionId!, setting: 'ask' });
      await refresh();
    } catch (err) {
      console.error('Failed to remove permission:', err);
    }
  };

  if (!meta) return <div>Permission not found</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4 mb-8">
        <div className="h-10 w-10 rounded-xl bg-accent-500/10 text-accent-500 flex items-center justify-center flex-none">
          <meta.icon size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-bold text-text-primary">{meta.label}</h2>
          <p className="text-sm text-text-muted mt-1">{meta.description}</p>
        </div>
      </div>

      <SettingsCard title="Default behavior" description="Sites automatically follow this setting when you visit them.">
        <div className="py-4 space-y-4">
          <label className="flex items-center gap-3 cursor-pointer group">
            <input type="radio" name="default" className="w-4 h-4 accent-accent-500" defaultChecked />
            <div className="text-sm text-text-primary group-hover:text-accent-500 transition-colors">
              {meta.defaultSetting === 'ask' ? 'Ask before sending (recommended)' : 
               meta.defaultSetting === 'allow' ? 'Sites can use this' : 'Don\'t allow sites to use this'}
            </div>
          </label>
        </div>
      </SettingsCard>

      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-text-primary">Customized behaviors</h3>
        <p className="text-2xs text-text-muted">Sites listed below follow a custom setting instead of the default.</p>
        
        <SettingsCard>
          <div className="divide-y divide-border-subtle/30">
            {permissionSites.length > 0 ? (
              permissionSites.map((site) => (
                <div key={site.origin} className="flex items-center gap-4 py-3 px-1 hover:bg-black/[0.01] dark:hover:bg-white/[0.01] transition-colors group">
                  <div className="h-8 w-8 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] flex items-center justify-center text-text-secondary">
                    <Globe size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-text-primary truncate">{site.origin}</div>
                    <div className={cn(
                      "text-[10px] font-medium mt-0.5 capitalize",
                      site.setting === 'allow' ? 'text-green-500' : 'text-red-500'
                    )}>
                      {site.setting}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => navigate(`/privacy/site-settings/site/${encodeURIComponent(site.origin)}`)}
                      className="p-1.5 rounded-lg text-text-muted hover:text-text-primary transition-colors"
                    >
                      <ChevronRight size={14} />
                    </button>
                    <button
                      onClick={() => removePermission(site.origin)}
                      className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors"
                      title="Reset to default"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-12 text-center space-y-2">
                <Info size={24} className="mx-auto text-text-muted opacity-20" />
                <p className="text-xs text-text-muted italic">No sites have customized this permission.</p>
              </div>
            )}
          </div>
        </SettingsCard>
      </div>
    </div>
  );
}
