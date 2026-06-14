import { useEffect, useState } from 'react';
import { Shield, Cpu, Puzzle, RefreshCw, Key, Monitor, FileText, AlertCircle, CheckCircle2, XCircle, Info } from 'lucide-react';
import { cn } from '@/lib/cn';

interface DiagnosticsData {
  media: {
    hasWidevine: boolean;
    hasH264: boolean;
    hasHEVC: boolean;
    canPlayProprietary: boolean;
    hardwareAccelerationEnabled: boolean;
  };
  security: {
    sandboxEnabled: boolean;
    contextIsolationEnabled: boolean;
    processPerSiteEnabled: boolean;
    activeProcesses: { pid: number; url: string; type: string }[];
  };
  sync: {
    lastSyncTime: number;
    connectionState: string;
    pendingOps: number;
    error?: string;
  };
}

export function DiagnosticsPage() {
  const [data, setData] = useState<DiagnosticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [media, security, sync] = await Promise.all([
          window.bridge.getMediaCapabilities(),
          window.bridge.getSecurityDiagnostics(),
          window.bridge.getSyncStatus(),
        ]);
        setData({ media, security, sync });
      } catch (err) {
        console.error('Failed to load diagnostics:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen text-text-muted">
        <RefreshCw size={32} className="animate-spin mb-4 text-accent-500" />
        <p className="text-sm font-medium">Collecting system diagnostics...</p>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="max-w-5xl mx-auto py-12 px-8">
      <header className="mb-12">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-xl bg-accent-500/10 text-accent-500">
            <Monitor size={24} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">System Diagnostics</h1>
        </div>
        <p className="text-text-secondary text-lg">
          Detailed overview of browser capabilities, security status, and underlying hardware support.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Media & DRM Section */}
        <Section title="Media & Content Protection" icon={Shield}>
          <div className="space-y-4">
            <StatusRow 
              label="Widevine DRM" 
              status={data.media.hasWidevine} 
              note={data.media.hasWidevine ? "Provisioned & Ready" : "Unavailable (VMP signing required)"}
            />
            <StatusRow 
              label="Proprietary Codecs (H.264)" 
              status={data.media.hasH264} 
            />
            <StatusRow 
              label="HEVC Support" 
              status={data.media.hasHEVC} 
            />
            <StatusRow 
              label="Hardware Acceleration" 
              status={data.media.hardwareAccelerationEnabled} 
            />
            {!data.media.hasWidevine && (
              <div className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 flex gap-3 text-xs leading-relaxed">
                <AlertCircle size={16} className="flex-none mt-0.5" />
                <p>
                  Widevine DRM is typically unavailable in unsigned development builds of Electron.
                  Premium services like Netflix or Spotify may fail to play content.
                </p>
              </div>
            )}
          </div>
        </Section>

        {/* Security Section */}
        <Section title="Security Architecture" icon={Key}>
          <div className="space-y-4">
            <StatusRow label="Process Sandboxing" status={data.security.sandboxEnabled} />
            <StatusRow label="Context Isolation" status={data.security.contextIsolationEnabled} />
            <StatusRow label="Process-per-site" status={data.security.processPerSiteEnabled} />
            <div className="pt-2 border-t border-border-subtle/30">
              <div className="text-[10px] font-bold text-text-muted uppercase tracking-wider mb-2">Active Processes</div>
              <div className="space-y-1">
                {data.security.activeProcesses.slice(0, 5).map((p, i) => (
                  <div key={i} className="flex items-center justify-between text-xs py-1">
                    <span className="text-text-secondary truncate max-w-[200px]">{p.url || 'Internal'}</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.05] text-text-muted">PID: {p.pid}</span>
                  </div>
                ))}
                {data.security.activeProcesses.length > 5 && (
                  <div className="text-[10px] text-text-muted italic">...and {data.security.activeProcesses.length - 5} more</div>
                )}
              </div>
            </div>
          </div>
        </Section>

        {/* Sync Section */}
        <Section title="Real-time Sync Health" icon={RefreshCw}>
          <div className="space-y-4">
            <StatusRow 
              label="Connection State" 
              status={data.sync.connectionState === 'connected'} 
              note={data.sync.connectionState}
            />
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Pending Operations</span>
              <span className="font-medium">{data.sync.pendingOps}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Last Sync</span>
              <span className="font-medium">{data.sync.lastSyncTime > 0 ? new Date(data.sync.lastSyncTime).toLocaleString() : 'Never'}</span>
            </div>
            {data.sync.error && (
              <div className="mt-4 p-4 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-border-subtle/30 text-text-secondary flex gap-3 text-xs leading-relaxed">
                <Info size={16} className="flex-none mt-0.5 text-accent-500" />
                <p>{data.sync.error}</p>
              </div>
            )}
          </div>
        </Section>

        {/* Browser Core Section */}
        <Section title="Browser Core" icon={Cpu}>
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Chrome Engine</span>
              <span className="font-mono text-xs">{(window as any).navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1]}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Electron</span>
              <span className="font-mono text-xs">{(window as any).process?.versions?.electron || 'Unknown'}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Platform</span>
              <span className="font-mono text-xs">{window.bridge.platform}</span>
            </div>
          </div>
        </Section>
      </div>

      <footer className="mt-12 pt-8 border-t border-border-subtle/30 text-center">
        <p className="text-xs text-text-muted">
          All data on this page is generated locally and never leaves your machine.
        </p>
      </footer>
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: any; children: React.ReactNode }) {
  return (
    <div className="p-8 rounded-[32px] bg-surface-elevated border border-border-subtle/60 shadow-soft-sm">
      <div className="flex items-center gap-3 mb-6">
        <Icon size={18} className="text-accent-500" />
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function StatusRow({ label, status, note }: { label: string; status: boolean; note?: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <div className="flex flex-col">
        <span className="text-sm font-medium">{label}</span>
        {note && <span className="text-[10px] text-text-muted">{note}</span>}
      </div>
      {status ? (
        <CheckCircle2 size={18} className="text-emerald-500" />
      ) : (
        <XCircle size={18} className="text-red-500 opacity-40" />
      )}
    </div>
  );
}
