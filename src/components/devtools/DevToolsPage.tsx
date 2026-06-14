import { useEffect, useState, useCallback, useRef } from 'react';
import { useActiveTab } from '@/hooks/useActiveTab';
import { Code, Variable, Columns, Wifi, Loader2, AlertCircle, X, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/cn';
import { getInternalParams } from '@/lib/url';
import { DevToolsConsole } from './DevToolsConsole';
import { DevToolsElements } from './DevToolsElements';
import { DevToolsNetwork } from './DevToolsNetwork';

type Panel = 'elements' | 'console' | 'network' | 'sources';

const PANELS: { id: Panel; label: string; icon: typeof Code }[] = [
  { id: 'elements', label: 'Elements', icon: Code },
  { id: 'console', label: 'Console', icon: Variable },
  { id: 'network', label: 'Network', icon: Wifi },
  { id: 'sources', label: 'Sources', icon: Columns },
];

export function DevToolsPage() {
  const activeTab = useActiveTab();
  const [activePanel, setActivePanel] = useState<Panel>('console');
  const [attached, setAttached] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const cleanupRef = useRef<(() => void)[]>([]);

  const params = getInternalParams(activeTab?.url || '');
  const targetTabId = params.get('tabId') || activeTab?.id || '';

  const attach = useCallback(async () => {
    if (!targetTabId) return;
    setAttaching(true);
    setError('');
    try {
      await window.bridge.devtoolsAttach(targetTabId);
      setAttached(true);
      setTimeout(() => setReady(true), 100);
    } catch (err: any) {
      setError(err.message || 'Failed to attach debugger');
    } finally {
      setAttaching(false);
    }
  }, [targetTabId]);

  const detach = useCallback(async () => {
    if (!targetTabId) return;
    try {
      await window.bridge.devtoolsDetach(targetTabId);
    } catch { /* ignore */ }
    setAttached(false);
    setReady(false);
  }, [targetTabId]);

  useEffect(() => {
    attach();
    const unsubDetached = window.bridge.onDevToolsDetached(() => {
      setAttached(false);
      setReady(false);
    });
    cleanupRef.current.push(unsubDetached);
    return () => {
      detach();
      cleanupRef.current.forEach(fn => fn());
      cleanupRef.current = [];
    };
  }, [attach, detach]);

  const PanelIcon = PANELS.find(p => p.id === activePanel)?.icon || Variable;

  return (
    <div className="h-full flex flex-col bg-surface text-text-primary">
      <div className="flex items-center justify-between px-4 py-1.5 border-b border-border-subtle/60 bg-surface-elevated/50 shrink-0">
        <div className="flex items-center gap-1">
          <PanelIcon size={14} className="text-accent-500 mr-1.5" />
          <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">DevTools</span>
          {activeTab && (
            <span className="text-[11px] text-text-muted ml-2 truncate max-w-[200px]">
              — {activeTab.title || activeTab.url}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!attached && !attaching && (
            <button
              onClick={attach}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-accent-500/10 text-accent-600 dark:text-accent-400 hover:bg-accent-500/20 transition-colors"
            >
              Attach
            </button>
          )}
          {attaching && (
            <span className="text-[11px] text-text-muted flex items-center gap-1">
              <Loader2 size={11} className="animate-spin" /> Attaching...
            </span>
          )}
          {attached && (
            <span className="text-[11px] text-green-500 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500" /> Attached
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-xs text-red-600 dark:text-red-400">
          <AlertCircle size={12} />
          {error}
          <button onClick={() => setError('')} className="ml-auto"><X size={12} /></button>
        </div>
      )}

      <div className="flex border-b border-border-subtle/40 bg-surface shrink-0">
        {PANELS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActivePanel(id)}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2 text-[11px] font-medium border-b-2 transition-colors",
              activePanel === id
                ? "border-accent-500 text-accent-600 dark:text-accent-400"
                : "border-transparent text-text-muted hover:text-text-secondary hover:border-border-subtle"
            )}
          >
            <Icon size={12} />
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-hidden">
        {!attached && !attaching && !error && (
          <div className="flex items-center justify-center h-full text-xs text-text-muted">
            Debugger not attached. Click "Attach" to connect.
          </div>
        )}
        {attaching && (
          <div className="flex items-center justify-center h-full text-xs text-text-muted">
            <Loader2 size={14} className="animate-spin mr-2" /> Connecting debugger...
          </div>
        )}
        {attached && (
          <>
            {activePanel === 'console' && <DevToolsConsole tabId={targetTabId} ready={ready} />}
            {activePanel === 'elements' && <DevToolsElements tabId={targetTabId} ready={ready} />}
            {activePanel === 'network' && <DevToolsNetwork tabId={targetTabId} ready={ready} />}
            {activePanel === 'sources' && (
              <div className="flex items-center justify-center h-full text-xs text-text-muted">
                Sources panel coming soon
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
