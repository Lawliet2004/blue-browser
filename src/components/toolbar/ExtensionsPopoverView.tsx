import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Puzzle, Pin, PinOff, Trash2, FolderOpen, Globe, RefreshCw, X, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { getHighestRisk, getHostPermissionSummary } from '@shared/extension-permissions';

interface ExtEntry {
  id: string;
  name: string;
  version: string;
  enabled?: boolean;
  manifest?: {
    description?: string;
    icons?: Record<string, string>;
    permissions?: string[];
    host_permissions?: string[];
    browser_action?: { default_icon?: Record<string, string> | string };
    action?: { default_icon?: Record<string, string> | string };
  };
}

function getExtIcon(ext: ExtEntry): string | null {
  const icons =
    ext.manifest?.browser_action?.default_icon ||
    ext.manifest?.action?.default_icon ||
    ext.manifest?.icons;
  if (!icons) return null;
  if (typeof icons === 'string') return icons;
  const sizes = Object.keys(icons).map(Number).sort((a, b) => b - a);
  if (sizes.length === 0) return null;
  const best = sizes.find((s) => s >= 32) || sizes[0];
  const iconPath = (icons as Record<string, string>)[String(best)];
  if (!iconPath) return null;
  return `chrome-extension://${ext.id}/${iconPath}`;
}

export function ExtensionsPopoverView() {
  const [extensions, setExtensions] = useState<ExtEntry[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [installUrl, setInstallUrl] = useState('');
  const [installing, setInstalling] = useState(false);
  const [installError, setInstallError] = useState('');
  const errorContentRef = useRef<HTMLDivElement>(null);
  const [errorHeight, setErrorHeight] = useState(0);
  const [tab, setTab] = useState<'all' | 'pinned'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setLoading(true);
    try {
      const [exts, pinned] = await Promise.all([
        window.bridge.getExtensions(),
        window.bridge.getPinnedExtensions(),
      ]);
      setExtensions(exts as ExtEntry[]);
      setPinnedIds(pinned || []);
    } catch (err) {
      console.error('Failed to load extensions', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  // Measure actual error content height so framer-motion can animate it
  // (motion cannot interpolate to/from 'auto')
  useEffect(() => {
    if (installError && errorContentRef.current) {
      setErrorHeight(errorContentRef.current.scrollHeight);
    }
  }, [installError]);

  const handleInstall = async () => {
    const url = installUrl.trim();
    if (!url) return;
    setInstalling(true);
    setInstallError('');
    try {
      await window.bridge.installExtensionFromUrl(url);
      setInstallUrl('');
      await refresh();
    } catch (err: any) {
      setInstallError(err?.message || 'Installation failed');
    } finally {
      setInstalling(false);
    }
  };

  const handleLoadUnpacked = async () => {
    await window.bridge.loadExtension();
    await refresh();
  };

  const handleRemove = async (id: string) => {
    await window.bridge.removeExtension(id);
    const newPinned = pinnedIds.filter((p) => p !== id);
    if (newPinned.length !== pinnedIds.length) {
      await window.bridge.setPinnedExtensions(newPinned);
      setPinnedIds(newPinned);
    }
    await refresh();
  };

  const togglePin = async (id: string) => {
    const newPinned = pinnedIds.includes(id)
      ? pinnedIds.filter((p) => p !== id)
      : [...pinnedIds, id];
    setPinnedIds(newPinned);
    await window.bridge.setPinnedExtensions(newPinned);
  };

  const openExtensionPopup = async (id: string) => {
    await window.bridge.openExtensionPopup(id);
  };

  const displayExts = tab === 'pinned'
    ? extensions.filter((e) => pinnedIds.includes(e.id))
    : extensions;

  return (
    <div className="w-full h-full flex flex-col overflow-hidden rounded-xl bg-surface shadow-2xl border border-white/5">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 flex items-center gap-2 border-b border-white/5">
        <div className="w-7 h-7 rounded-lg bg-accent-500/20 flex items-center justify-center flex-none">
          <Puzzle size={14} className="text-accent-500" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-semibold text-text-primary leading-tight">Extensions</h2>
          <p className="text-[10px] text-text-secondary leading-none mt-0.5">
            {extensions.length} installed
          </p>
        </div>
        <button
          onClick={refresh}
          className="w-6 h-6 rounded-md hover:bg-white/5 flex items-center justify-center transition-colors"
          title="Refresh"
        >
          <RefreshCw size={12} className="text-text-secondary" />
        </button>
      </div>

      {/* Tab pills */}
      <div className="px-3 py-2 flex gap-1 border-b border-white/5">
        {(['all', 'pinned'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'px-2.5 py-1 rounded-md text-xs font-medium transition',
              tab === t
                ? 'bg-accent-500/20 text-accent-400'
                : 'text-text-secondary hover:bg-white/5 hover:text-text-primary',
            )}
          >
            {t === 'all' ? 'All' : 'Pinned'}
            {t === 'pinned' && pinnedIds.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-accent-500/30 text-accent-400 text-[9px] font-bold">
                {pinnedIds.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Extension list */}
      <div className="flex-1 overflow-y-auto min-h-0 py-1.5 px-2">
        {loading ? (
          <div className="flex items-center justify-center h-20 text-text-secondary text-xs">
            Loading…
          </div>
        ) : displayExts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-24 gap-2 text-text-secondary">
            <Puzzle size={22} strokeWidth={1.5} className="opacity-40" />
            <span className="text-xs opacity-60">
              {tab === 'pinned' ? 'No pinned extensions' : 'No extensions installed'}
            </span>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {displayExts.map((ext) => {
              const iconUrl = getExtIcon(ext);
              const isPinned = pinnedIds.includes(ext.id);
              const permCount = ext.manifest?.permissions?.length ?? 0;
              return (
                <motion.div
                  key={ext.id}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-default"
                >
                  {/* Icon */}
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-none bg-white/5 cursor-pointer"
                    onClick={() => openExtensionPopup(ext.id)}
                    title="Open extension popup"
                  >
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt={ext.name}
                        className="w-5 h-5 rounded object-contain"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      />
                    ) : (
                      <Globe size={14} className="text-text-secondary" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0 overflow-hidden">
                    <p className="text-xs font-medium text-text-primary truncate">{ext.name}</p>
                    <p className="text-[10px] text-text-secondary truncate">
                      v{ext.version}
                      {permCount > 0 ? ` · ${permCount} permission${permCount > 1 ? 's' : ''}` : ''}
                    </p>
                  </div>

                  {/* Actions — shown on hover */}
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => togglePin(ext.id)}
                      title={isPinned ? 'Unpin' : 'Pin to toolbar'}
                      className={cn(
                        'w-6 h-6 rounded-md flex items-center justify-center transition-colors',
                        isPinned
                          ? 'text-accent-400 hover:bg-accent-500/20'
                          : 'text-text-secondary hover:bg-white/5 hover:text-text-primary',
                      )}
                    >
                      {isPinned ? <Pin size={11} /> : <PinOff size={11} />}
                    </button>
                    <button
                      onClick={() => handleRemove(ext.id)}
                      title="Remove extension"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-text-secondary hover:bg-red-500/15 hover:text-red-400 transition-colors"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {/* Install section */}
      <div className="px-3 py-2.5 border-t border-white/5 space-y-2">
        {/* CRX/URL install */}
        <div className="flex gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={installUrl}
            onChange={(e) => setInstallUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleInstall()}
            placeholder="Install from CRX URL…"
            className="flex-1 min-w-0 bg-white/5 border border-white/8 rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder-text-secondary/50 outline-none focus:border-accent-500/50 focus:ring-1 focus:ring-accent-500/20 transition"
          />
          <button
            onClick={handleInstall}
            disabled={installing || !installUrl.trim()}
            className="flex-none px-2.5 py-1.5 rounded-lg bg-accent-500/20 text-accent-400 text-xs font-medium hover:bg-accent-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1"
          >
            {installing ? (
              <RefreshCw size={11} className="animate-spin" />
            ) : (
              <Plus size={11} />
            )}
            {installing ? 'Installing…' : 'Install'}
          </button>
        </div>

        {/* Error message — uses measured height because framer-motion can't interpolate 'auto' */}
        <AnimatePresence>
          {installError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: errorHeight }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 overflow-hidden"
            >
              <div ref={errorContentRef}>
                <X size={11} className="text-red-400 flex-none" />
                <span className="text-[11px] text-red-400 leading-tight">{installError}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Load unpacked */}
        <button
          onClick={handleLoadUnpacked}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/8 transition-colors text-xs text-text-secondary hover:text-text-primary"
        >
          <FolderOpen size={12} />
          <span>Load unpacked extension…</span>
        </button>
      </div>
    </div>
  );
}
