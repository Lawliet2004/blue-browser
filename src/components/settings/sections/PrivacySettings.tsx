import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { Select } from '@/components/shared/Select';
import { Button } from '@/components/shared/Button';
import { ClearDataModal } from '@/components/history/ClearDataModal';
import { ChevronRight, Trash2, ShieldCheck } from 'lucide-react';

interface Props {
  searchQuery?: string;
}

export function PrivacySettings({ searchQuery = '' }: Props) {
  const navigate = useNavigate();
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);
  const [clearOpen, setClearOpen] = useState(false);

  return (
    <div className="space-y-8">
      <SettingsCard title="Safety Check">
        <SettingsRow
          label="Check now"
          description="Chrome can help keep you safe from data breaches, bad extensions, and more."
        >
          <Button variant="primary" size="sm" onClick={() => navigate('/privacy/safety-check')}>
            <ShieldCheck size={14} className="mr-1.5" /> Check now
          </Button>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Browsing data">
        <SettingsRow
          label="Clear browsing data"
          description="Remove history, cookies, cache and more."
        >
          <Button variant="secondary" size="sm" onClick={() => setClearOpen(true)}>
            <Trash2 size={14} /> Clear data
          </Button>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Tracking and cookies">
        <SettingsRow
          label="Ad-blocking"
          description="Block trackers and intrusive advertisements."
        >
          <Toggle checked={settings.adBlockingEnabled} onChange={(v) => set('adBlockingEnabled', v)} />
        </SettingsRow>
        <SettingsRow
          label="Strict Fingerprinting Protection"
          description="Prevents websites from using hardware and browser APIs to uniquely identify you."
        >
          <Toggle checked={settings.fingerprintingProtection} onChange={(v) => set('fingerprintingProtection', v)} />
        </SettingsRow>
        <SettingsRow
          label="Send a 'Do Not Track' request"
          description="Most sites don't honor this — but you can ask politely."
        >
          <Toggle checked={settings.doNotTrack} onChange={(v) => set('doNotTrack', v)} />
        </SettingsRow>
        <SettingsRow
          label="Block third-party cookies"
          description="May break some sites that rely on cross-site auth."
        >
          <Toggle
            checked={settings.blockThirdPartyCookies}
            onChange={(v) => set('blockThirdPartyCookies', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Clear data on exit"
          description="Automatically clear cookies and browsing data when you close the browser."
        >
          <Toggle checked={settings.clearDataOnExit} onChange={(v) => set('clearDataOnExit', v)} />
        </SettingsRow>
        <SettingsRow
          label="See all site data and permissions"
          description="Inspect, edit, create, and delete stored cookies and site permissions."
        >
          <Button variant="secondary" size="sm" onClick={() => navigate('/privacy/site-settings')}>
            Open <ChevronRight size={14} />
          </Button>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="System Security & Isolation">
        <SettingsRow
          label="Security Diagnostics"
          description="View active process isolation, sandbox status, and renderer process tree."
        >
          <Button variant="secondary" size="sm" onClick={() => navigate('/privacy/diagnostics')}>
            Open Diagnostics <ChevronRight size={14} className="ml-1" />
          </Button>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Web3 & Advanced Privacy">
        <SettingsRow
          label="Tor Integration"
          description="Route browsing through the Tor network. (Unsupported Platform Feature)"
        >
          <Toggle checked={settings.torIntegration} onChange={() => {}} disabled={true} />
        </SettingsRow>
        <SettingsRow
          label="Crypto Wallet Integration"
          description="Built-in wallet for Ethereum and Solana. (Unsupported Platform Feature)"
        >
          <Toggle checked={settings.walletIntegration} onChange={() => {}} disabled={true} />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Security">
        <SettingsRow
          label="Always use secure connections"
          description="Upgrade all navigations to HTTPS and warn you before loading insecure sites."
        >
          <Toggle checked={settings.httpsOnlyMode} onChange={(v) => set('httpsOnlyMode', v)} />
        </SettingsRow>
        <SettingsRow
          label="Digital Rights Management (DRM)"
          description="Allow sites to play protected content (e.g. Netflix, Spotify). Requires Widevine."
        >
          <Toggle checked={settings.drmEnabled} onChange={(v) => set('drmEnabled', v)} />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Safe Browsing">
        <SettingsRow
          label="Protection level"
          description="Warn before downloading dangerous files or visiting malicious sites."
        >
          <Select
            value={settings.safeBrowsing}
            onChange={(v) => set('safeBrowsing', v as typeof settings.safeBrowsing)}
            options={[
              { value: 'enhanced', label: 'Enhanced', description: 'Real-time Google Safe Browsing API' },
              { value: 'standard', label: 'Standard', description: 'Built-in blocklist (recommended)' },
              { value: 'off', label: 'Off', description: 'No protection' },
            ]}
          />
        </SettingsRow>
        {settings.safeBrowsing === 'enhanced' && (
          <SettingsRow
            label="Google Safe Browsing API Key"
            description="Required for Enhanced protection. Get a free key at console.cloud.google.com."
          >
            <input
              type="password"
              value={settings.safeBrowsingApiKey || ''}
              onChange={(e) => set('safeBrowsingApiKey', e.target.value)}
              placeholder="Enter API key..."
              className="w-full max-w-xs bg-white/5 border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/50 outline-none focus:border-accent-500/50 focus:ring-1 focus:ring-accent-500/20 transition font-mono"
            />
          </SettingsRow>
        )}
      </SettingsCard>

      <ClearDataModal open={clearOpen} onClose={() => setClearOpen(false)} />
    </div>
  );
}
