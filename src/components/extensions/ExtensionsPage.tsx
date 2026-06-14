import { useEffect, useState, useCallback } from 'react';
import { Puzzle, Trash2, Plus, AlertCircle, ExternalLink, Settings, ShieldCheck, Globe, ShieldAlert, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { IconButton } from '@/components/shared/IconButton';
import { Toggle } from '@/components/shared/Toggle';
import { Modal } from '@/components/shared/Modal';
import { cn } from '@/lib/cn';
import { getPermissionInfo, getHostPermissionSummary, getHighestRisk, riskColor } from '@shared/extension-permissions';

export function ExtensionsPage() {
  const [extensions, setExtensions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExtension, setSelectedExtension] = useState<any | null>(null);

  const refreshExtensions = useCallback(async () => {
    setLoading(true);
    try {
      const all = await window.bridge.getExtensions();
      setExtensions(all);
    } catch (err) {
      console.error('Failed to get extensions:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshExtensions();
  }, [refreshExtensions]);

  const handleLoadUnpacked = async () => {
    try {
      const ext = await window.bridge.loadExtension();
      if (ext) {
        refreshExtensions();
      }
    } catch (err) {
      console.error('Failed to load extension:', err);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await window.bridge.removeExtension(id);
      refreshExtensions();
    } catch (err) {
      console.error('Failed to remove extension:', err);
    }
  };

  const handleToggle = async (id: string, enabled: boolean) => {
    try {
      await window.bridge.setExtensionEnabled(id, enabled);
      setExtensions(prev => prev.map(ext => ext.id === id ? { ...ext, enabled } : ext));
    } catch (err) {
      console.error('Failed to toggle extension:', err);
    }
  };

  const perms = selectedExtension?.manifest?.permissions || [];
  const hosts = selectedExtension?.manifest?.host_permissions || [];
  const hasHighRisk = getHighestRisk(perms) === 'high';

  return (
    <div className="max-w-4xl mx-auto py-10 px-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <Puzzle size={24} className="text-accent-500" />
          <h1 className="text-2xl font-semibold">Extensions</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => window.bridge.requestNewTab('chrome://webstore')}
            variant="secondary"
            className="rounded-full shadow-soft-sm"
          >
            <ShoppingCart size={14} className="mr-1.5" /> Get Extensions
          </Button>
          <Button onClick={handleLoadUnpacked} className="rounded-full shadow-soft-sm">
            <Plus size={14} className="mr-1.5" /> Load unpacked
          </Button>
        </div>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 mb-8 flex gap-3 text-amber-700 dark:text-amber-400 shadow-sm shadow-amber-500/5">
        <AlertCircle size={18} className="flex-none mt-0.5 text-amber-500" />
        <div className="text-xs leading-relaxed">
          <p className="font-bold mb-1 underline decoration-amber-500/30 underline-offset-2">Experimental Feature</p>
          <p>Chrome Extension support in this clone is currently limited to loading unpacked local directories. Full Chrome Web Store integration is not yet available.</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 text-text-muted">Loading extensions...</div>
      ) : extensions.length === 0 ? (
        <div className="text-center py-20 text-text-muted border-2 border-dashed border-border-subtle/40 rounded-3xl bg-black/[0.01] dark:bg-white/[0.01]">
          <Puzzle size={40} className="mx-auto mb-3 opacity-20" />
          <div className="text-sm font-medium text-text-secondary">No extensions installed</div>
          <p className="text-2xs mt-1">Select "Load unpacked" to test a local extension.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {extensions.map((ext) => {
            const extPerms = ext.manifest?.permissions || [];
            const extHosts = ext.manifest?.host_permissions || [];
            const extRisk = getHighestRisk(extPerms);
            return (
              <div
                key={ext.id}
                className={cn(
                  "flex flex-col p-6 rounded-[24px] bg-surface-elevated border border-border-subtle/60 transition duration-300 group shadow-soft-sm hover:shadow-soft-md",
                  !ext.enabled && "opacity-75 grayscale-[0.5]"
                )}
              >
                <div className="flex items-start gap-4 mb-4">
                  <div className="h-12 w-12 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center flex-none ring-1 ring-black/5 dark:ring-white/5">
                    <Puzzle size={24} className="text-text-secondary opacity-60" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <h3 className="font-semibold text-[15px] text-text-primary truncate pr-2">{ext.name}</h3>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.05] text-text-muted uppercase tracking-wider">v{ext.version}</span>
                    </div>
                    <p className="text-[13px] text-text-secondary line-clamp-2 leading-snug min-h-[40px]">
                      {ext.manifest?.description || ext.description || 'No description provided.'}
                    </p>
                    {extPerms.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2">
                        {extRisk === 'high' && <ShieldAlert size={11} className="text-red-500" />}
                        <span className={cn(
                          'text-[10px] font-medium',
                          extRisk === 'high' ? 'text-red-500' : extRisk === 'medium' ? 'text-amber-500' : 'text-text-secondary'
                        )}>
                          {extPerms.length} permission{extPerms.length > 1 ? 's' : ''}{extHosts.length > 0 ? ` · ${getHostPermissionSummary(extHosts)}` : ''}
                        </span>
                      </div>
                    )}
                    {ext.warnings && ext.warnings.length > 0 && (
                      <div className="mt-2 text-[10px] font-medium text-red-500 flex flex-col gap-1">
                        {ext.warnings.map((w: string, i: number) => (
                          <div key={i} className="flex items-start gap-1">
                            <AlertCircle size={12} className="flex-none mt-[1px]" />
                            <span className="leading-tight">{w}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between pt-4 border-t border-border-subtle/30">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedExtension(ext)}
                      className="h-8 px-3 text-[12px] font-medium text-text-secondary hover:text-text-primary hover:bg-black/[0.04] dark:hover:bg-white/[0.04] rounded-lg transition flex items-center gap-1.5"
                    >
                      Details
                    </button>
                    <button
                      onClick={() => handleRemove(ext.id)}
                      className="h-8 px-3 text-[12px] font-medium text-red-500/80 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition flex items-center gap-1.5"
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                  <Toggle
                    checked={ext.enabled}
                    onChange={(v) => handleToggle(ext.id, v)}
                    label={`Enable ${ext.name}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={!!selectedExtension}
        onClose={() => setSelectedExtension(null)}
        title={selectedExtension?.name}
        width="lg"
      >
        <div className="p-6 overflow-y-auto max-h-[70vh]">
          <div className="flex items-center gap-6 mb-8">
            <div className="h-20 w-20 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center flex-none ring-1 ring-black/5 dark:ring-white/5">
              <Puzzle size={40} className="text-text-secondary opacity-40" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-xl font-bold">{selectedExtension?.name}</h2>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.05] text-text-muted">v{selectedExtension?.version}</span>
              </div>
              <p className="text-sm text-text-secondary max-w-lg leading-relaxed">
                {selectedExtension?.manifest?.description || selectedExtension?.description || 'No description provided.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6">
            {hasHighRisk && (
              <div className="bg-red-500/8 border border-red-500/20 rounded-xl p-4 flex gap-3">
                <ShieldAlert size={18} className="flex-none mt-0.5 text-red-500" />
                <div className="text-xs text-red-600 dark:text-red-400 leading-relaxed">
                  <p className="font-bold mb-0.5">Powerful Permissions</p>
                  <p>This extension can read and modify sensitive data across all websites. Only enable extensions from sources you trust.</p>
                </div>
              </div>
            )}

            <section>
              <h3 className="text-xs font-bold uppercase tracking-widest text-text-muted mb-4 flex items-center gap-2">
                <ShieldCheck size={14} className="text-accent-500" />
                Permissions
              </h3>
              <div className="space-y-2">
                {perms.length > 0 ? (
                  perms.map((p: string) => {
                    const info = getPermissionInfo(p);
                    return (
                      <div key={p} className="flex items-start gap-3 p-3 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-border-subtle/20">
                        <span className={cn(
                          'inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border mt-0.5',
                          riskColor(info.risk)
                        )}>
                          {info.risk}
                        </span>
                        <div className="min-w-0">
                          <span className="text-sm font-medium text-text-primary">{p}</span>
                          <p className="text-xs text-text-secondary mt-0.5">{info.description}</p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-sm text-text-muted italic px-2">No special permissions requested.</p>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-xs font-bold uppercase tracking-widest text-text-muted mb-4 flex items-center gap-2">
                <Globe size={14} className="text-accent-500" />
                Site Access · {getHostPermissionSummary(hosts)}
              </h3>
              <div className="p-4 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-border-subtle/20">
                {hosts.length > 0 ? (
                  <div className="space-y-1.5">
                    {hosts.map((h: string) => (
                      <div key={h} className="flex items-center gap-2 text-sm text-text-secondary">
                        <Globe size={12} className="text-text-muted flex-none" />
                        <code className="text-xs font-mono bg-black/[0.04] dark:bg-white/[0.04] px-2 py-0.5 rounded">{h}</code>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-text-secondary leading-relaxed">This extension does not require access to specific websites.</p>
                )}
              </div>
            </section>

            <section className="pt-4 border-t border-border-subtle/20">
              <div className="flex items-center justify-between p-4 rounded-xl bg-black/[0.02] dark:bg-white/[0.02]">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-black/[0.05] dark:bg-white/[0.05] flex items-center justify-center">
                    <Puzzle size={16} className="text-text-secondary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">ID</p>
                    <p className="text-xs font-mono text-text-muted">{selectedExtension?.id}</p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                  }}
                  className="hidden"
                >
                  <Settings size={14} className="mr-1.5" /> Extension options
                </Button>
              </div>
            </section>
          </div>
        </div>
        <div className="p-4 bg-black/[0.03] dark:bg-white/[0.03] flex justify-end gap-3 border-t border-border-subtle/20">
          <Button variant="ghost" size="sm" onClick={() => setSelectedExtension(null)}>
            Close
          </Button>
        </div>
      </Modal>
    </div>
  );
}
