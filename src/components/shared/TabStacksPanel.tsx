import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Layers, Plus, RotateCcw, Trash2, Folder } from 'lucide-react';
import { useBrowserStore } from '@/stores/browserStore';
import { useStacksStore } from '@/stores/stacksStore';
import { IconButton } from './IconButton';
import { SIDE_PANEL_WIDTH } from '@/lib/constants/layout';

interface TabStacksPanelProps {
  shellHeight: number;
}

function relativeDate(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

export function TabStacksPanel({ shellHeight }: TabStacksPanelProps) {
  const open = useBrowserStore((s) => s.stacksPanelOpen);
  const setOpen = useBrowserStore((s) => s.setStacksPanelOpen);
  const tabs = useBrowserStore((s) => s.tabs);
  const { stacks, refresh, saveStack, restoreStack, removeStack } = useStacksStore();
  const [stackName, setStackName] = useState('');

  useEffect(() => {
    if (open) {
      refresh();
    }
  }, [open, refresh]);

  const handleSave = async () => {
    if (!stackName.trim() || tabs.length === 0) return;
    const tabsToSave = tabs.map((t) => ({
      url: t.url,
      title: t.title || t.url,
      favicon: t.favicon,
    }));
    saveStack(stackName.trim(), tabsToSave);

    // Save current tab IDs
    const tabIdsToClose = tabs.map((t) => t.id);

    // Request new tab first to prevent window close
    await window.bridge.requestNewTab('chrome://newtab');

    // Close stashed tabs
    for (const id of tabIdsToClose) {
      try {
        await window.bridge.closeTab(id);
        useBrowserStore.getState().removeTab(id);
      } catch (err) {
        console.error('Failed to close stashed tab:', err);
      }
    }

    setStackName('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: SIDE_PANEL_WIDTH }}
          animate={{ x: 0 }}
          exit={{ x: SIDE_PANEL_WIDTH }}
          transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
          className="fixed right-0 bottom-0 z-45 flex flex-col bg-surface-elevated border-l border-border-subtle select-none overflow-hidden"
          style={{ top: shellHeight, width: SIDE_PANEL_WIDTH }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle bg-surface-overlay/85 backdrop-blur-md">
            <div className="flex items-center gap-2 text-text-primary">
              <Layers size={16} className="text-accent-500" />
              <span className="text-sm font-semibold">Tab Stacks</span>
            </div>
            <IconButton onClick={() => setOpen(false)} aria-label="Close panel">
              <X size={15} />
            </IconButton>
          </div>

          {/* Save section */}
          <div className="p-4 border-b border-border-subtle bg-black/[0.01] dark:bg-white/[0.01]">
            <div className="text-xs text-text-secondary font-medium mb-2">Stash current session</div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Session name (e.g. Research)"
                value={stackName}
                onChange={(e) => setStackName(e.target.value)}
                className="flex-1 bg-black/[0.05] dark:bg-white/[0.05] border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/55 focus:outline-none focus:border-accent-500"
              />
              <button
                onClick={handleSave}
                disabled={!stackName.trim() || tabs.length === 0}
                className="px-3 py-1.5 bg-accent-500 text-white rounded-lg text-xs font-medium hover:bg-accent-600 disabled:opacity-40 disabled:hover:bg-accent-500 transition-colors flex items-center gap-1"
              >
                <Plus size={13} />
                <span>Save</span>
              </button>
            </div>
          </div>

          {/* Stacks List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {stacks.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-10 text-text-secondary">
                <Folder size={28} className="text-text-muted mb-2 stroke-[1.5]" />
                <div className="text-xs font-medium">No saved stacks yet</div>
                <div className="text-[10px] text-text-muted mt-1 max-w-[200px]">
                  Enter a session name above to stash your current tabs.
                </div>
              </div>
            ) : (
              stacks.map((stack) => (
                <div
                  key={stack.id}
                  className="p-3 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-border-subtle hover:border-border-focus transition-colors group"
                >
                  <div className="font-semibold text-xs text-text-primary truncate mb-0.5">
                    {stack.name}
                  </div>
                  <div className="text-[10px] text-text-secondary mb-2.5">
                    {stack.tabs.length} {stack.tabs.length === 1 ? 'tab' : 'tabs'} · {relativeDate(stack.createdAt)}
                  </div>

                  {/* Favicons Row */}
                  <div className="flex items-center gap-1 mb-3 overflow-hidden h-[16px]">
                    {stack.tabs.slice(0, 5).map((t, idx) => (
                      <span
                        key={idx}
                        className="w-4 h-4 rounded-sm bg-black/5 dark:bg-white/5 flex items-center justify-center"
                        title={t.title}
                      >
                        {t.favicon ? (
                          <img
                            src={t.favicon}
                            alt=""
                            className="w-3.5 h-3.5 object-contain"
                            onError={(e) => (e.currentTarget.style.display = 'none')}
                          />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-text-secondary" />
                        )}
                      </span>
                    ))}
                    {stack.tabs.length > 5 && (
                      <span className="text-[8px] text-text-secondary pl-0.5">
                        +{stack.tabs.length - 5}
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => restoreStack(stack.id)}
                      className="flex-1 py-1.5 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-500 hover:text-white rounded-lg text-[10px] font-medium transition flex items-center justify-center gap-1"
                    >
                      <RotateCcw size={11} />
                      <span>Restore</span>
                    </button>
                    <button
                      onClick={() => removeStack(stack.id)}
                      className="p-1.5 text-text-secondary hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                      title="Delete stack"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
