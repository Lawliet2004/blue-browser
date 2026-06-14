import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCw, Square, Terminal as TerminalIcon, FolderOpen, ChevronDown, Check, MousePointerClick } from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { useBrowserStore } from '@/stores/browserStore';
import { useActiveTab } from '@/hooks/useActiveTab';
import { getInternalParams } from '@/lib/url';
import { cn } from '@/lib/cn';

type Shell = 'default' | 'cmd' | 'powershell' | 'bash';

const SHELL_LABELS: Record<Shell, string> = {
  default: 'Default Shell',
  cmd: 'Command Prompt',
  powershell: 'PowerShell',
  bash: 'Bash',
};

function availableShells(platform: NodeJS.Platform | string): Shell[] {
  if (platform === 'win32') return ['cmd', 'powershell', 'bash'];
  return ['default', 'bash', 'powershell'];
}

// ---------------------------------------------------------------------------
// Per-tab persistence
// ---------------------------------------------------------------------------

interface TerminalSessionRecord {
  term: Terminal;
  fit: FitAddon;
  /** PTY started? */
  ptyStarted: boolean;
  /** The (shell|cwd) tuple this PTY was started for. */
  sessionKey: string;
  /** Last reported size, to skip redundant resize IPC. */
  lastCols: number;
  lastRows: number;
  /** Disposers attached at xterm-instance scope (live for the tab's lifetime). */
  outputUnsub: (() => void) | null;
  dataDisposer: { dispose: () => void } | null;
  resizeDisposer: { dispose: () => void } | null;
}

const sessions = new Map<string, TerminalSessionRecord>();

function getOrCreateSession(tabId: string): TerminalSessionRecord {
  const existing = sessions.get(tabId);
  if (existing) return existing;

  const term = new Terminal({
    convertEol: false,
    cursorBlink: true,
    fontFamily:
      'ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", "Cascadia Mono", Menlo, monospace',
    fontSize: 13,
    lineHeight: 1.25,
    scrollback: 10_000,
    allowProposedApi: true,
    theme: {
      background: '#0c0c0c',
      foreground: '#f1f1f1',
      cursor: '#f1f1f1',
      cursorAccent: '#0c0c0c',
      selectionBackground: '#264f78',
      black: '#0c0c0c',
      red: '#e06c75',
      green: '#98c379',
      yellow: '#e5c07b',
      blue: '#61afef',
      magenta: '#c678dd',
      cyan: '#56b6c2',
      white: '#dcdfe4',
      brightBlack: '#5c6370',
      brightRed: '#ff7b86',
      brightGreen: '#b5e890',
      brightYellow: '#ffd181',
      brightBlue: '#82c0ff',
      brightMagenta: '#e088f7',
      brightCyan: '#7dd5e0',
      brightWhite: '#ffffff',
    },
  });

  const fit = new FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new WebLinksAddon());

  const record: TerminalSessionRecord = {
    term,
    fit,
    ptyStarted: false,
    sessionKey: '',
    lastCols: 80,
    lastRows: 24,
    outputUnsub: null,
    dataDisposer: null,
    resizeDisposer: null,
  };
  sessions.set(tabId, record);
  return record;
}

function disposeSession(tabId: string): void {
  const rec = sessions.get(tabId);
  if (!rec) return;
  try {
    rec.outputUnsub?.();
    rec.dataDisposer?.dispose();
    rec.resizeDisposer?.dispose();
  } catch {
    /* ignore */
  }
  try {
    rec.term.dispose();
  } catch {
    /* ignore */
  }
  sessions.delete(tabId);
  try {
    void window.bridge.stopTerminal(tabId);
  } catch {
    /* ignore */
  }
}

let storeSubscribed = false;
function ensureStoreSubscription(): void {
  if (storeSubscribed) return;
  storeSubscribed = true;
  let prevTabIds = new Set<string>(useBrowserStore.getState().tabs.map((t) => t.id));
  useBrowserStore.subscribe((state) => {
    const next = new Set(state.tabs.map((t) => t.id));
    for (const id of prevTabIds) {
      if (!next.has(id) && sessions.has(id)) disposeSession(id);
    }
    prevTabIds = next;
  });
}

// Module-level diagnostic flag — flip to true via DevTools console:
//   window.__TERMINAL_DEBUG__ = true
// to get verbose logs when investigating focus/IPC issues.
declare global {
  interface Window {
    __TERMINAL_DEBUG__?: boolean;
  }
}
function dbg(...args: unknown[]): void {
  if (typeof window !== 'undefined' && window.__TERMINAL_DEBUG__) {
    // eslint-disable-next-line no-console
    console.log('[terminal]', ...args);
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TerminalPage() {
  const activeTab = useActiveTab();
  const tabId = activeTab?.id;
  const url = activeTab?.url ?? 'chrome://terminal';

  const params = useMemo(() => getInternalParams(url), [url]);
  const shell = (params.get('shell') as Shell | null) ?? 'default';
  const cwd = params.get('cwd') ?? '';
  const sessionKey = `${shell}|${cwd}`;

  const [running, setRunning] = useState(false);
  const [focused, setFocused] = useState(false);
  const [shellMenuOpen, setShellMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const shellMenuRef = useRef<HTMLDivElement | null>(null);

  const platform = window.bridge?.platform ?? 'win32';
  const shells = useMemo(() => availableShells(platform), [platform]);
  const friendlyShell = SHELL_LABELS[shell];

  // Make sure we're subscribed to tab-close events for cleanup.
  useEffect(() => {
    ensureStoreSubscription();
  }, []);

  // Tab title.
  useEffect(() => {
    if (!tabId) return;
    const cwdLabel = cwd ? cwd.split(/[\\/]/).filter(Boolean).pop() : null;
    const title = cwdLabel ? `${friendlyShell} — ${cwdLabel}` : friendlyShell;
    useBrowserStore.getState().updateTab(tabId, { title });
  }, [tabId, friendlyShell, cwd]);

  // -----------------------------------------------------------------
  // useLayoutEffect: open xterm, fit, attach listeners, focus.
  //
  // useLayoutEffect (not useEffect) so the DOM mutation, fit, and focus
  // happen synchronously after React commits, before the browser paints.
  // That avoids the gap where the user sees the terminal but it hasn't
  // grabbed focus yet.
  // -----------------------------------------------------------------
  useLayoutEffect(() => {
    if (!tabId || !containerRef.current) return;

    const rec = getOrCreateSession(tabId);
    const container = containerRef.current;

    // Open or re-attach xterm.
    const xtermEl = (rec.term as unknown as { element?: HTMLElement }).element;
    if (!xtermEl) {
      rec.term.open(container);
      dbg('opened xterm in', container);
    } else if (xtermEl.parentElement !== container) {
      container.appendChild(xtermEl);
      dbg('reattached xterm element to new container');
    }

    // Fit to container. Wrap in a try because container may briefly have 0
    // height during the route transition.
    const tryFit = () => {
      try {
        rec.fit.fit();
        rec.lastCols = rec.term.cols;
        rec.lastRows = rec.term.rows;
        dbg('fit', rec.lastCols, 'x', rec.lastRows);
      } catch (err) {
        dbg('fit failed', err);
      }
    };
    // Fit immediately, then again on next frame to catch any layout that
    // wasn't fully resolved on the first pass (flexbox + ResizeObserver
    // sometimes need a frame to settle, and a stale row count makes the
    // bottom prompt line clip below the viewport).
    tryFit();
    const rafId = requestAnimationFrame(() => tryFit());

    // Listeners are persistent for the lifetime of the xterm instance.
    // Re-creating them on every mount loses keystrokes that arrive between
    // dispose and re-attach, so we only attach once and re-use.
    if (!rec.dataDisposer) {
      rec.dataDisposer = rec.term.onData((data) => {
        dbg('onData', JSON.stringify(data));
        // Use the current tabId from the closure of *this* getOrCreateSession
        // call — which is the tabId the session was created for.
        void window.bridge.sendTerminalInput({ tabId, data });
      });
    }
    if (!rec.resizeDisposer) {
      rec.resizeDisposer = rec.term.onResize(({ cols, rows }) => {
        if (cols === rec.lastCols && rows === rec.lastRows) return;
        rec.lastCols = cols;
        rec.lastRows = rows;
        dbg('onResize', cols, 'x', rows);
        void window.bridge.resizeTerminal({ tabId, cols, rows });
      });
    }

    // Subscribe to PTY output. Re-subscribe on each mount because the
    // subscription unsub is per-component-instance.
    rec.outputUnsub?.();
    rec.outputUnsub = window.bridge.onTerminalOutput((event) => {
      if (event.tabId !== tabId) return;
      rec.term.write(event.data);
      if (event.exitCode !== undefined && event.exitCode !== null) {
        setRunning(false);
        rec.ptyStarted = false;
      }
    });

    // Focus the textarea — xterm's focus() routes to its internal textarea.
    // Multiple attempts because the omnibox releases focus asynchronously
    // after Enter, and the route-transition animation re-runs layout.
    const focusAttempts = [0, 30, 80, 200, 500];
    const focusTimers = focusAttempts.map((delay) =>
      window.setTimeout(() => {
        // Don't grab focus if the user is in another input (e.g. they
        // already clicked the address bar to type a new URL).
        const active = document.activeElement as HTMLElement | null;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
          if (!active.closest('.xterm')) return;
        }
        try {
          rec.term.focus();
          tryFit();
          dbg('focus attempt @', delay, 'ms');
        } catch {
          /* ignore */
        }
      }, delay),
    );

    // Track xterm focus state visibly so the user can tell whether the
    // terminal is going to receive their keystrokes.
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement | null;
    const onFocus = () => {
      setFocused(true);
      dbg('focused');
    };
    const onBlur = () => {
      setFocused(false);
      dbg('blurred');
    };
    textarea?.addEventListener('focus', onFocus);
    textarea?.addEventListener('blur', onBlur);
    if (textarea && document.activeElement === textarea) setFocused(true);

    // Auto-fit on container resize.
    const ro = new ResizeObserver(() => tryFit());
    ro.observe(container);

    // Start (or restart) the PTY when (shell|cwd) changes.
    const restart = async () => {
      if (rec.sessionKey === sessionKey && rec.ptyStarted) {
        setRunning(true);
        return;
      }
      if (rec.ptyStarted) {
        await window.bridge.stopTerminal(tabId);
        rec.term.clear();
      }
      rec.sessionKey = sessionKey;
      rec.ptyStarted = true;
      setRunning(true);
      dbg('startTerminal', { shell, cwd, cols: rec.lastCols, rows: rec.lastRows });
      await window.bridge.startTerminal({
        tabId,
        shell,
        cwd: cwd || undefined,
        cols: rec.lastCols,
        rows: rec.lastRows,
      });
    };
    void restart();

    return () => {
      ro.disconnect();
      textarea?.removeEventListener('focus', onFocus);
      textarea?.removeEventListener('blur', onBlur);
      for (const id of focusTimers) window.clearTimeout(id);
      cancelAnimationFrame(rafId);
      // dataDisposer / resizeDisposer / outputUnsub stay alive across mounts
      // (they're per-session, not per-render). disposeSession() drops them
      // when the tab is closed.
    };
  }, [tabId, sessionKey, shell, cwd]);

  // Click-outside for shell menu.
  useEffect(() => {
    if (!shellMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!shellMenuRef.current?.contains(e.target as Node)) setShellMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [shellMenuOpen]);

  const stop = useCallback(async () => {
    if (!tabId) return;
    await window.bridge.stopTerminal(tabId);
    const rec = sessions.get(tabId);
    if (rec) rec.ptyStarted = false;
    setRunning(false);
  }, [tabId]);

  const restart = useCallback(async () => {
    if (!tabId) return;
    const rec = sessions.get(tabId);
    if (!rec) return;
    await window.bridge.stopTerminal(tabId);
    rec.term.clear();
    rec.ptyStarted = true;
    rec.sessionKey = sessionKey;
    setRunning(true);
    await window.bridge.startTerminal({
      tabId,
      shell,
      cwd: cwd || undefined,
      cols: rec.lastCols,
      rows: rec.lastRows,
    });
    rec.term.focus();
  }, [tabId, sessionKey, shell, cwd]);

  const switchShell = useCallback(
    (newShell: Shell) => {
      setShellMenuOpen(false);
      if (!tabId || newShell === shell) return;
      const newParams = new URLSearchParams(params);
      if (newShell === 'default') newParams.delete('shell');
      else newParams.set('shell', newShell);
      const qs = newParams.toString();
      const newUrl = qs ? `chrome://terminal?${qs}` : 'chrome://terminal';
      useBrowserStore.getState().updateTab(tabId, { url: newUrl, isInternal: true });
    },
    [tabId, shell, params],
  );

  const openCwd = useCallback(() => {
    if (cwd) void window.bridge.openFolder(cwd);
  }, [cwd]);

  const focusTerminal = useCallback(() => {
    const rec = tabId ? sessions.get(tabId) : null;
    rec?.term.focus();
  }, [tabId]);

  return (
    <div className="flex h-full flex-col bg-[#0c0c0c] text-[#f1f1f1]">
      {/* Header */}
      <div className="flex h-10 flex-none items-center gap-2 bg-[#1b1b1b] px-3 shadow-[inset_0_-4px_8px_-4px_rgba(0,0,0,0.3)]">
        <TerminalIcon size={14} className="flex-none text-[#8ab4f8]" />

        <div ref={shellMenuRef} className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setShellMenuOpen((v) => !v)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-white/90 hover:bg-white/10"
          >
            {friendlyShell}
            <ChevronDown size={12} className={cn('transition-transform', shellMenuOpen && 'rotate-180')} />
          </button>
          {shellMenuOpen && (
            <div className="absolute left-0 top-full z-50 mt-1 min-w-[160px] overflow-hidden rounded-md bg-[#242424] shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
              {shells.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => switchShell(s)}
                  className={cn(
                    'flex w-full items-center justify-between px-3 py-1.5 text-xs text-left transition-colors',
                    'hover:bg-white/10',
                    s === shell && 'text-[#8ab4f8]',
                  )}
                >
                  {SHELL_LABELS[s]}
                  {s === shell && <Check size={12} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {cwd && (
          <button
            type="button"
            onClick={openCwd}
            title={`Open ${cwd} in file explorer`}
            className="ml-1 inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 text-xs text-white/70 hover:bg-white/10 hover:text-white"
          >
            <FolderOpen size={12} className="flex-none" />
            <span className="truncate font-mono text-[11px]">{cwd}</span>
          </button>
        )}

        <div className="ml-auto flex items-center gap-1">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-2xs font-medium',
              running ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/50',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', running ? 'bg-emerald-400' : 'bg-white/40')} />
            {running ? 'Running' : 'Stopped'}
          </span>
          <button
            type="button"
            onClick={restart}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-white/80 hover:bg-white/10"
            title="Restart terminal"
          >
            <RotateCw size={12} />
            Restart
          </button>
          <button
            type="button"
            onClick={stop}
            disabled={!running}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-white/80 hover:bg-white/10 disabled:opacity-40"
            title="Stop terminal"
          >
            <Square size={11} />
            Stop
          </button>
        </div>
      </div>

      {/* xterm renders here. No padding on the container — FitAddon gets
          easily confused by mixed padding sources (container + xterm's own
          viewport). Visual breathing room comes from xterm's internal
          padding via the .xterm-viewport CSS rule below. */}
      <div
        ref={containerRef}
        className="terminal-host relative min-h-0 flex-1 overflow-hidden"
        // mousedown (not click) so we steal focus before the textarea
        // re-blurs on a stray drag selection.
        onMouseDown={focusTerminal}
      >
        {/* Focus hint — appears when xterm doesn't have focus, telling the
            user to click. Without this, "I can't type" is mysterious. */}
        {!focused && running && (
          <button
            type="button"
            onClick={focusTerminal}
            className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-1 text-2xs text-amber-200 ring-1 ring-amber-500/30 hover:bg-amber-500/25"
          >
            <MousePointerClick size={11} />
            Click to type
          </button>
        )}
      </div>
    </div>
  );
}
