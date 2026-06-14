import { useEffect, useState } from 'react';
import { Camera, Mic, MapPin, Bell, Lock, ShieldAlert, ChevronRight, Database } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useActiveTab } from '@/hooks/useActiveTab';
import { CertificateModal } from './CertificateModal';
import { CookieManagerModal } from './CookieManagerModal';

interface SitePermissionsPopoverProps {
  url: string;
  onClose: () => void;
}

interface PermissionItem {
  key: string;
  label: string;
  icon: any;
  dbKey: string;
}

const PERMISSION_ITEMS: PermissionItem[] = [
  { key: 'media-camera', label: 'Camera & Microphone', icon: Camera, dbKey: 'media' },
  { key: 'geolocation', label: 'Location', icon: MapPin, dbKey: 'geolocation' },
  { key: 'notifications', label: 'Notifications', icon: Bell, dbKey: 'notifications' },
];

export function SitePermissionsPopover({ url, onClose }: SitePermissionsPopoverProps) {
  const activeTab = useActiveTab();
  const [origin, setOrigin] = useState('');
  const [permissions, setPermissions] = useState<Record<string, 'allow' | 'block' | 'ask'>>({});
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [cookieModalOpen, setCookieManagerOpen] = useState(false);
  const [cookieCount, setCookieCount] = useState(0);
  const isHttps = /^https:\/\//i.test(url);

  useEffect(() => {
    try {
      const parsed = new URL(url);
      setOrigin(parsed.hostname);
    } catch {
      setOrigin(url);
    }
  }, [url]);

  useEffect(() => {
    if (!origin) return;
    (async () => {
      try {
        const rows = await window.bridge.getSitePermissions({ origin });
        const map: Record<string, 'allow' | 'block' | 'ask'> = {};
        rows.forEach((r) => {
          map[r.permission] = r.setting;
        });
        setPermissions(map);
        
        const cookies = await window.bridge.getCookies({ domain: origin });
        setCookieCount(cookies.length);
      } catch (err) {
        console.error('Failed to get site data', err);
      }
    })();
  }, [origin]);

  const togglePermission = async (permissionKey: string) => {
    const current = permissions[permissionKey] || 'ask';
    let next: 'allow' | 'block' | 'ask' = 'ask';
    if (current === 'ask') next = 'allow';
    else if (current === 'allow') next = 'block';
    else next = 'ask';

    setPermissions((prev) => ({ ...prev, [permissionKey]: next }));
    try {
      await window.bridge.setSitePermission({ origin, permission: permissionKey, setting: next });
    } catch (err) {
      console.error('Failed to update permission', err);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-transparent" onClick={onClose} />
      <div className="absolute left-0 top-full mt-2.5 z-50 w-72 rounded-xl bg-surface-elevated/95 backdrop-blur-xl shadow-soft-xl p-4 text-text-primary text-left">
        {/* Security Status Header */}
        <div 
          onClick={() => isHttps && activeTab?.certificate && setCertModalOpen(true)}
          className={cn(
            "flex items-start gap-2.5 mb-3.5 p-2 -mx-2 rounded-lg transition-colors cursor-default",
            isHttps && activeTab?.certificate && "hover:bg-black/[0.04] dark:hover:bg-white/[0.04] cursor-pointer"
          )}
        >
          <div className={cn(
            "p-1.5 rounded-lg flex-shrink-0 mt-0.5",
            isHttps ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"
          )}>
            {isHttps ? <Lock size={16} /> : <ShieldAlert size={16} />}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-xs text-text-primary flex items-center justify-between">
              {isHttps ? 'Connection is secure' : 'Connection is not secure'}
              {isHttps && activeTab?.certificate && <ChevronRight size={12} className="text-text-muted" />}
            </h3>
            <p className="text-[10px] text-text-secondary leading-normal mt-0.5">
              {isHttps
                ? 'Your information (for example, passwords or credit card numbers) is private when it is sent to this site.'
                : 'You should not enter any sensitive information on this site, as it could be intercepted.'}
            </p>
          </div>
        </div>

        {/* Origin name */}
        <div className="text-[10px] font-mono text-text-secondary bg-black/[0.02] dark:bg-white/[0.02] p-2 rounded-lg mb-3 break-all">
          {origin}
        </div>

        {/* Quick Links (Cookies/Site Data) */}
        <div className="space-y-1 mb-4">
           <button 
            onClick={() => setCookieManagerOpen(true)}
            className="flex items-center justify-between w-full p-2 -mx-2 rounded-lg text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
           >
              <div className="flex items-center gap-2.5">
                <Database size={14} className="text-text-muted" />
                <div className="flex flex-col">
                  <span className="text-xs font-medium">Cookies and site data</span>
                  <span className="text-[10px] text-text-muted">{cookieCount} cookies in use</span>
                </div>
              </div>
              <ChevronRight size={12} className="text-text-muted" />
           </button>
        </div>

        {/* Permissions list */}
        <div className="mt-4 pt-4 bg-black/[0.03] dark:bg-white/[0.03] -mx-4 -mb-4 p-4 rounded-b-xl">
          <h4 className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-2.5">
            Permissions
          </h4>
          <div className="space-y-2">
            {PERMISSION_ITEMS.map((item) => {
              const current = permissions[item.dbKey] || 'ask';
              const Icon = item.icon;
              return (
                <div key={item.key} className="flex items-center justify-between py-0.5">
                  <div className="flex items-center gap-2 text-text-secondary">
                    <Icon size={14} className="text-text-muted" strokeWidth={2} />
                    <span className="text-xs text-text-primary font-medium">{item.label}</span>
                  </div>
                  <button
                    onClick={() => togglePermission(item.dbKey)}
                    className={cn(
                      "text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize transition border border-transparent",
                      current === 'allow' && "bg-emerald-500/10 text-emerald-600",
                      current === 'block' && "bg-red-500/10 text-red-600",
                      current === 'ask' && "bg-black/[0.04] dark:bg-white/[0.06] text-text-secondary"
                    )}
                  >
                    {current === 'ask' ? 'Ask (default)' : current}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <CertificateModal 
        open={certModalOpen} 
        onClose={() => setCertModalOpen(false)} 
        certificate={activeTab?.certificate || null}
        origin={origin}
      />

      <CookieManagerModal
        open={cookieModalOpen}
        onClose={() => setCookieManagerOpen(false)}
        domain={origin}
      />
    </>
  );
}
