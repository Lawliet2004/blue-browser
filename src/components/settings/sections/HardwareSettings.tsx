import { useEffect, useState } from 'react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Usb, Bluetooth, Cpu, Shield, Globe, Trash2 } from 'lucide-react';
import { Button } from '@/components/shared/Button';

export function HardwareSettings() {
  const [permissions, setPermissions] = useState<any[]>([]);

  useEffect(() => {
    async function load() {
      const all = await window.bridge.getAllSitePermissions();
      // Filter for hardware permissions
      const hardwarePerms = all.filter(p => ['usb', 'serial', 'bluetooth'].includes(p.permission));
      setPermissions(hardwarePerms);
    }
    load();
  }, []);

  const handleRemove = async (origin: string, permission: string) => {
    await window.bridge.setSitePermission({ origin, permission, setting: 'ask' });
    setPermissions(prev => prev.filter(p => !(p.origin === origin && p.permission === permission)));
  };

  return (
    <div className="space-y-8">
      <SettingsCard 
        title="Device Choosers" 
        description="Manage sites that have requested access to your local hardware."
      >
        <div className="py-2">
          {permissions.length === 0 ? (
            <div className="py-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] text-text-muted flex items-center justify-center mx-auto mb-4">
                <Usb size={24} />
              </div>
              <p className="text-sm text-text-secondary italic">No hardware permissions granted yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle/20">
              {permissions.map((p, i) => {
                const Icon = p.permission === 'usb' ? Usb : p.permission === 'bluetooth' ? Bluetooth : Cpu;
                return (
                  <div key={`${p.origin}-${p.permission}-${i}`} className="py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] text-text-secondary">
                        <Icon size={18} />
                      </div>
                      <div>
                        <div className="text-sm font-medium">{p.origin}</div>
                        <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">
                          {p.permission} access · {p.setting}
                        </div>
                      </div>
                    </div>
                    <button 
                      onClick={() => handleRemove(p.origin, p.permission)}
                      className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SettingsCard>

      <SettingsCard title="System Hardware">
        <SettingsRow 
          label="WebUSB / WebSerial / WebBluetooth" 
          description="Prompt for device selection when a site requests access (Enabled by default)."
        >
          <div className="px-3 py-1 rounded-full bg-green-500/10 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-wider">
            Active
          </div>
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
