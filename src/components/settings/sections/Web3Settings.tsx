import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Coins, Wallet, Shield, Globe, Info, AlertCircle } from 'lucide-react';
import { Toggle } from '@/components/shared/Toggle';
import { useSettingsStore } from '@/stores/settingsStore';

export function Web3Settings() {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);

  return (
    <div className="space-y-8">
      <SettingsCard 
        title="Brave Rewards" 
        description="Earn tokens by viewing privacy-respecting ads and support your favorite creators."
      >
        <div className="flex flex-col gap-4 py-4">
          <div className="p-6 rounded-[32px] bg-orange-500/5 border border-orange-500/20 text-center">
            <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-orange-500 flex items-center justify-center mx-auto mb-4">
              <Coins size={24} />
            </div>
            <h3 className="font-bold text-lg mb-2">Rewards Node Unavailable</h3>
            <p className="text-sm text-text-secondary max-w-sm mx-auto leading-relaxed">
              Native BAT (Basic Attention Token) ledger nodes are not bundled in this Electron clone. Rewards and tipping are currently unsupported.
            </p>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard 
        title="Brave Wallet" 
        description="A secure, multi-chain crypto wallet built into the browser."
      >
        <div className="flex flex-col gap-4 py-4">
          <div className="flex items-center justify-between p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-border-subtle/30">
            <div className="flex items-center gap-3">
              <Wallet size={20} className="text-text-muted" />
              <div>
                <div className="text-sm font-medium">Native Wallet Backend</div>
                <div className="text-[10px] text-text-muted">Status: Not Installed</div>
              </div>
            </div>
            <div className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-wider">
              Unsupported
            </div>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Decentralized Web">
        <SettingsRow 
          label="IPFS Routing" 
          description="Resolve ipfs:// and ipns:// addresses natively (Experimental stub)."
        >
          <div className="flex flex-col items-end gap-1">
            <Toggle checked={false} disabled onChange={() => {}} />
            <span className="text-[10px] text-amber-500 font-bold uppercase tracking-wider">UI Only</span>
          </div>
        </SettingsRow>
        <SettingsRow 
          label="Tor Private Windows" 
          description="Route private window traffic through the Tor network."
          hideDivider
        >
          <div className="flex flex-col items-end gap-1">
            <Toggle checked={false} disabled onChange={() => {}} />
            <span className="text-[10px] text-red-500 font-medium italic">Tor binary not found</span>
          </div>
        </SettingsRow>
      </SettingsCard>

      <div className="p-6 rounded-[32px] bg-black/[0.02] dark:bg-white/[0.02] border border-dashed border-border-subtle/60 flex gap-4">
        <Info size={20} className="text-accent-500 flex-none mt-0.5" />
        <p className="text-xs text-text-muted leading-relaxed">
          Honesty Policy: This browser is a high-fidelity clone. For security and stability, 
          proprietary blockchain nodes and Tor proxies are not included. Feature toggles 
          are provided for UI completeness and future extension points.
        </p>
      </div>
    </div>
  );
}
