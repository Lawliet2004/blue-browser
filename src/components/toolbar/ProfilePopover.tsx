import { motion, AnimatePresence } from 'framer-motion';
import { User, Settings, Plus, Shield, Cloud, CloudOff } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';

interface ProfilePopoverProps {
  open: boolean;
  onClose: () => void;
  rect: DOMRect | null;
}

export function ProfilePopover({ open, onClose, rect }: ProfilePopoverProps) {
  const { settings, set } = useSettingsStore();
  const activeProfile = settings.profiles.find(p => p.id === settings.activeProfileId) || settings.profiles[0];

  if (!rect) return null;

  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-[9998]" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
            style={{
              top: rect.bottom + 8,
              right: window.innerWidth - rect.right - 12,
            }}
            className="fixed z-[9999] w-72 bg-surface-elevated glass shadow-soft-xl rounded-2xl overflow-hidden border border-border-subtle/60"
          >
            {/* Active Profile Header */}
            <div className="p-5 flex flex-col items-center text-center bg-black/[0.02] dark:bg-white/[0.02] border-b border-border-subtle/40">
              <div className="w-16 h-16 rounded-full bg-accent-500/10 flex items-center justify-center text-accent-500 mb-3 border-2 border-accent-500/20 shadow-inner">
                {activeProfile.avatar ? (
                  <img src={activeProfile.avatar} className="w-full h-full rounded-full object-cover" />
                ) : (
                  <User size={32} />
                )}
              </div>
              <h2 className="font-semibold text-text-primary text-base mb-0.5">{activeProfile.name}</h2>
              <p className="text-xs text-text-muted mb-4">{activeProfile.email || 'Local Profile'}</p>
              
              <div className="w-full py-2.5 px-4 rounded-xl bg-surface border border-border-subtle/60 flex items-center justify-between text-xs transition-colors hover:bg-surface-hover cursor-pointer group">
                <div className="flex items-center gap-2">
                  {activeProfile.isSyncEnabled ? (
                    <Cloud size={14} className="text-emerald-500" />
                  ) : (
                    <CloudOff size={14} className="text-text-muted" />
                  )}
                  <span className={activeProfile.isSyncEnabled ? "text-text-primary font-medium" : "text-text-secondary"}>
                    {activeProfile.isSyncEnabled ? 'Sync is on' : 'Sync is off'}
                  </span>
                </div>
                <button className="text-accent-500 font-medium hover:underline opacity-0 group-hover:opacity-100 transition-opacity">Turn on</button>
              </div>
            </div>

            {/* Profiles List */}
            <div className="py-2">
              <div className="px-4 py-2 text-[10px] font-bold text-text-muted uppercase tracking-wider">Other Profiles</div>
              {settings.profiles.map(p => (
                <button
                  key={p.id}
                  onClick={() => {
                    if (p.id !== settings.activeProfileId) {
                      set('activeProfileId', p.id);
                      window.bridge.switchProfile(p.id);
                      onClose();
                    }
                  }}
                  className={cn(
                    "w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors",
                    p.id === settings.activeProfileId ? "bg-accent-500/5 cursor-default" : "hover:bg-surface-hover"
                  )}
                >
                  <div className="w-7 h-7 rounded-full bg-black/[0.05] dark:bg-white/[0.05] flex items-center justify-center text-text-secondary">
                    {p.avatar ? <img src={p.avatar} className="w-full h-full rounded-full" /> : <User size={14} />}
                  </div>
                  <span className={cn("text-sm flex-1 truncate", p.id === settings.activeProfileId ? "font-medium text-text-primary" : "text-text-secondary")}>
                    {p.name}
                  </span>
                  {p.id === settings.activeProfileId && <div className="w-1.5 h-1.5 rounded-full bg-accent-500" />}
                </button>
              ))}

              <button className="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-surface-hover transition-colors mt-1 border-t border-border-subtle/30">
                <div className="w-7 h-7 rounded-full bg-black/[0.05] dark:bg-white/[0.05] flex items-center justify-center text-text-secondary">
                  <Plus size={14} />
                </div>
                <span className="text-sm text-text-secondary">Add new profile</span>
              </button>
            </div>

            {/* Footer Actions */}
            <div className="p-2 bg-black/[0.02] dark:bg-white/[0.02] border-t border-border-subtle/40 flex flex-col gap-1">
              <button className="w-full px-3 py-2 flex items-center gap-3 text-left hover:bg-surface-hover rounded-lg transition-colors text-xs text-text-secondary">
                <Settings size={14} />
                Manage profiles
              </button>
              <button className="w-full px-3 py-2 flex items-center gap-3 text-left hover:bg-surface-hover rounded-lg transition-colors text-xs text-text-secondary">
                <Shield size={14} />
                Privacy and security
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
