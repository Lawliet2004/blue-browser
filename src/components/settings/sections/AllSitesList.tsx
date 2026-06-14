import { useState, useEffect } from 'react';
import { Globe, Trash2, Search, ChevronRight, Filter } from 'lucide-react';
import { SettingsCard } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/cn';

interface OriginGroup {
  origin: string;
  permissions: any[];
}

export function AllSitesList({ searchQuery = '' }: { searchQuery?: string }) {
  const navigate = useNavigate();
  const [sites, setSites] = useState<OriginGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    try {
      const allPermissions = await window.bridge.getAllSitePermissions();
      // Group by origin
      const grouped = allPermissions.reduce((acc, p) => {
        if (!acc[p.origin]) acc[p.origin] = { origin: p.origin, permissions: [] };
        acc[p.origin].permissions.push(p);
        return acc;
      }, {} as Record<string, OriginGroup>);
      
      setSites(Object.values(grouped));
    } catch (err) {
      console.error('Failed to load all sites:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const deleteSite = async (origin: string) => {
    if (!window.confirm(`Clear all permissions and data for ${origin}?`)) return;
    try {
      await window.bridge.deleteOriginPermissions({ origin });
      await refresh();
    } catch (err) {
      console.error('Failed to delete origin data:', err);
    }
  };

  const filtered = sites.filter(s => 
    s.origin.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">All sites</h2>
          <p className="text-2xs text-text-muted">Stored data and permissions across all origins.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={refresh} disabled={loading}>
          Refresh
        </Button>
      </div>

      <SettingsCard>
        <div className="divide-y divide-border-subtle/30">
          {filtered.length > 0 ? (
            filtered.map((site) => (
              <div
                key={site.origin}
                className="flex items-center gap-4 py-3 px-1 hover:bg-black/[0.01] dark:hover:bg-white/[0.01] transition-colors group"
              >
                <div className="h-8 w-8 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] flex items-center justify-center text-text-secondary">
                  <Globe size={16} />
                </div>
                <div 
                  className="flex-1 min-w-0 cursor-pointer"
                  onClick={() => navigate(`/privacy/site-settings/site/${encodeURIComponent(site.origin)}`)}
                >
                  <div className="text-sm font-medium text-text-primary truncate">{site.origin}</div>
                  <div className="text-[10px] text-text-muted">
                    {site.permissions.length} permissions set
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => deleteSite(site.origin)}
                    className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    title="Reset permissions"
                  >
                    <Trash2 size={14} />
                  </button>
                  <button
                    onClick={() => navigate(`/privacy/site-settings/site/${encodeURIComponent(site.origin)}`)}
                    className="p-1.5 rounded-lg text-text-muted hover:text-text-primary transition-colors"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-xs text-text-muted">
              {loading ? 'Loading sites...' : 'No sites with custom permissions found.'}
            </div>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
