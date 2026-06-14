import { useState, useEffect } from 'react';
import { Shield, ShieldAlert, Cpu, Lock, Unlock, Server } from 'lucide-react';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { cn } from '@/lib/cn';

interface SecurityDiagnosticsData {
  sandboxEnabled: boolean;
  contextIsolationEnabled: boolean;
  processPerSiteEnabled: boolean;
  activeProcesses: {
    pid: number;
    url: string;
    type: string;
  }[];
}

export function SecurityDiagnostics() {
  const [data, setData] = useState<SecurityDiagnosticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDiagnostics = async () => {
    setLoading(true);
    try {
      const result = await window.bridge.getSecurityDiagnostics();
      setData(result);
    } catch (err) {
      console.error('Failed to fetch security diagnostics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDiagnostics();
  }, []);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-xl font-bold text-text-primary">Security Diagnostics</h2>
        <p className="text-sm text-text-muted">
          Detailed view of active process isolation, sandbox status, and process tree.
        </p>
      </div>

      <SettingsCard>
        <SettingsRow
          label="Strict Context Isolation"
          description={
            data?.contextIsolationEnabled
              ? 'Enabled. Web content is securely isolated from native APIs.'
              : 'Disabled. Web content may access native APIs (DANGEROUS).'
          }
        >
            <div className={cn("px-2.5 py-1 rounded-full text-[11px] font-medium uppercase tracking-wide", data?.contextIsolationEnabled ? "bg-green-500/10 text-green-600 dark:text-green-400" : "bg-red-500/10 text-red-600 dark:text-red-400")}>
              {data?.contextIsolationEnabled ? 'Secure' : 'Vulnerable'}
            </div>
        </SettingsRow>
        <SettingsRow
          label="Native Sandbox"
          description={
            data?.sandboxEnabled
              ? 'Enabled. OS-level sandbox is restricting renderer processes.'
              : 'Disabled. Renderers are running without OS sandbox constraints.'
          }
        >
            <div className={cn("px-2.5 py-1 rounded-full text-[11px] font-medium uppercase tracking-wide", data?.sandboxEnabled ? "bg-green-500/10 text-green-600 dark:text-green-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400")}>
              {data?.sandboxEnabled ? 'Secure' : 'Warning'}
            </div>
        </SettingsRow>
        <SettingsRow
          label="Process-per-site Model"
          description={
            data?.processPerSiteEnabled
              ? 'Enabled. Dedicated processes for individual domains.'
              : 'Disabled. Shared rendering processes.'
          }
        >
            <div className={cn("px-2.5 py-1 rounded-full text-[11px] font-medium uppercase tracking-wide", data?.processPerSiteEnabled ? "bg-green-500/10 text-green-600 dark:text-green-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400")}>
              {data?.processPerSiteEnabled ? 'Enabled' : 'Disabled'}
            </div>
        </SettingsRow>
      </SettingsCard>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary uppercase tracking-wider">Active Renderer Processes</h3>
          <Button variant="ghost" size="sm" onClick={fetchDiagnostics} disabled={loading}>
            Refresh Tree
          </Button>
        </div>

        {loading && !data ? (
          <div className="p-8 text-center text-text-muted">Loading process tree...</div>
        ) : (
          <div className="bg-surface-elevated border border-border-subtle rounded-xl overflow-hidden divide-y divide-border-subtle">
            {data?.activeProcesses.length === 0 ? (
              <div className="p-4 text-center text-sm text-text-muted">No active renderer processes found.</div>
            ) : (
              data?.activeProcesses.map((proc, i) => (
                <div key={`${proc.pid}-${i}`} className="p-3 flex items-center justify-between hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                  <div className="flex flex-col min-w-0 flex-1 mr-4">
                    <span className="text-[13px] font-medium text-text-primary truncate">
                      {proc.url}
                    </span>
                    <span className="text-[11px] text-text-muted capitalize">
                      {proc.type} WebContents
                    </span>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/5 text-[11px] font-mono text-text-secondary">
                      PID: {proc.pid}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
