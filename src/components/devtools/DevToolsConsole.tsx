import { useEffect, useState, useRef, useCallback } from 'react';
import { Trash2, CornerDownLeft, AlertCircle, AlertTriangle, Info, Bug, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

interface LogEntry {
  id: number;
  type: 'log' | 'info' | 'warn' | 'error' | 'debug';
  text: string;
  timestamp: number;
  stack?: string;
}

function formatArgs(params: any): string {
  if (!params) return '';
  if (params.args) {
    return params.args.map((a: any) => {
      if (a.type === 'string') return a.value;
      if (a.type === 'number' || a.type === 'boolean') return String(a.value);
      if (a.type === 'object') {
        try { return JSON.stringify(a.value || a.description || a.preview?.description || 'Object'); }
        catch { return a.description || 'Object'; }
      }
      if (a.type === 'undefined') return 'undefined';
      if (a.type === 'function') return a.description || 'ƒ()';
      return a.description || String(a.value) || String(a);
    }).join(' ');
  }
  return params.text || params.message || params.description || JSON.stringify(params);
}

export function DevToolsConsole({ tabId, ready }: { tabId: string; ready: boolean }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [input, setInput] = useState('');
  const [inputHistory, setInputHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [filter, setFilter] = useState<'all' | 'log' | 'warn' | 'error'>('all');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(0);

  const addLog = useCallback((entry: Omit<LogEntry, 'id' | 'timestamp'>) => {
    setLogs(prev => [...prev, { ...entry, id: ++idRef.current, timestamp: Date.now() }]);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const unsub = window.bridge.onDevToolsEvent(({ method, params }) => {
      if (method === 'Console.messageAdded') {
        const msg = params?.message;
        if (!msg) return;
        const typeMap: Record<string, LogEntry['type']> = {
          log: 'log', info: 'info', warning: 'warn', error: 'error', debug: 'debug',
        };
        addLog({ type: typeMap[msg.level] || 'log', text: msg.text, stack: msg.stackTrace?.callFrames?.map((f: any) => `  at ${f.functionName || '(anonymous)'} (${f.url}:${f.lineNumber}:${f.columnNumber})`).join('\n') });
      } else if (method === 'Runtime.consoleAPICalled') {
        addLog({ type: params.type || 'log', text: formatArgs(params) });
      } else if (method === 'Runtime.exceptionThrown') {
        const exc = params?.exceptionDetails;
        addLog({ type: 'error', text: exc?.text || exc?.exception?.description || 'Uncaught error', stack: exc?.stackTrace?.callFrames?.map((f: any) => `  at ${f.functionName || '(anonymous)'}`).join('\n') });
      }
    });
    return () => unsub();
  }, [ready, addLog]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const handleEval = async () => {
    if (!input.trim()) return;
    const code = input.trim();
    setInputHistory(prev => [code, ...prev.slice(0, 49)]);
    setInput('');
    setHistoryIdx(-1);
    addLog({ type: 'debug', text: `> ${code}` });
    try {
      const result = await window.bridge.devtoolsSend(tabId, 'Runtime.evaluate', {
        expression: code,
        includeCommandLineAPI: true,
        generatePreview: true,
      });
      if (result?.exceptionDetails) {
        addLog({ type: 'error', text: result.exceptionDetails.text || 'Uncaught', stack: result.exceptionDetails.exception?.description });
      } else if (result?.result) {
        const r = result.result;
        let text = '';
        if (r.type === 'string') text = `"${r.value}"`;
        else if (r.type === 'number' || r.type === 'boolean') text = String(r.value);
        else if (r.type === 'undefined') text = 'undefined';
        else if (r.type === 'object') {
          if (r.subtype === 'null') text = 'null';
          else if (r.preview) text = r.preview.description + ' ' + JSON.stringify(Object.fromEntries((r.preview.properties || []).map((p: any) => [p.name, p.value])));
          else text = r.description || JSON.stringify(r.value);
        } else text = r.description || String(r.value);
        addLog({ type: 'log', text });
      }
    } catch (err: any) {
      addLog({ type: 'error', text: err.message || 'Evaluation failed' });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleEval();
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (inputHistory.length > 0) {
        const newIdx = Math.min(historyIdx + 1, inputHistory.length - 1);
        setHistoryIdx(newIdx);
        setInput(inputHistory[newIdx]);
      }
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx > 0) {
        const newIdx = historyIdx - 1;
        setHistoryIdx(newIdx);
        setInput(inputHistory[newIdx]);
      } else {
        setHistoryIdx(-1);
        setInput('');
      }
    }
  };

  const filteredLogs = filter === 'all' ? logs : logs.filter(l => l.type === filter);
  const counts = {
    all: logs.length,
    error: logs.filter(l => l.type === 'error').length,
    warn: logs.filter(l => l.type === 'warn').length,
    log: logs.filter(l => l.type === 'log' || l.type === 'info' || l.type === 'debug').length,
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-1.5 px-3 py-1 border-b border-border-subtle/30 shrink-0">
        {(['all', 'error', 'warn', 'log'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "text-[10px] px-2 py-0.5 rounded-md font-medium transition-colors",
              filter === f ? "bg-accent-500/10 text-accent-600 dark:text-accent-400" : "text-text-muted hover:text-text-secondary"
            )}
          >
            {f === 'all' ? 'All' : f === 'error' ? 'Errors' : f === 'warn' ? 'Warnings' : 'Logs'}
            {counts[f] > 0 && <span className="ml-1 opacity-60">({counts[f]})</span>}
          </button>
        ))}
        <button
          onClick={() => setLogs([])}
          className="ml-auto text-text-muted hover:text-text-primary p-1 rounded"
          title="Clear console"
        >
          <Trash2 size={12} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto font-mono text-[12px] leading-relaxed">
        {filteredLogs.length === 0 && (
          <div className="flex items-center justify-center h-full text-text-muted text-[11px] italic">
            No messages
          </div>
        )}
        {filteredLogs.map((entry) => (
          <div
            key={entry.id}
            className={cn(
              "px-3 py-1 border-b border-border-subtle/10 hover:bg-black/[0.02] dark:hover:bg-white/[0.02]",
              entry.type === 'error' && "bg-red-500/5",
              entry.type === 'warn' && "bg-amber-500/5",
              entry.type === 'debug' && "opacity-70"
            )}
          >
            <div className="flex items-start gap-2">
              <span className="flex-none mt-0.5">
                {entry.type === 'error' && <XCircle size={12} className="text-red-500" />}
                {entry.type === 'warn' && <AlertTriangle size={12} className="text-amber-500" />}
                {entry.type === 'info' && <Info size={12} className="text-blue-500" />}
                {entry.type === 'debug' && <Bug size={12} className="text-text-muted" />}
                {entry.type === 'log' && <Info size={12} className="text-text-muted" />}
              </span>
              <pre className="flex-1 whitespace-pre-wrap break-all text-text-primary">{entry.text}</pre>
            </div>
            {entry.stack && (
              <pre className="ml-6 mt-1 text-[10px] text-text-muted whitespace-pre-wrap">{entry.stack}</pre>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="flex items-center gap-1.5 p-2 border-t border-border-subtle/30 bg-surface-elevated/50 shrink-0">
        <span className="text-[10px] text-text-muted font-mono">&gt;</span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Evaluate JavaScript..."
          className="flex-1 bg-transparent border-none outline-none text-[12px] font-mono text-text-primary placeholder:text-text-muted/50"
        />
        <button
          onClick={handleEval}
          disabled={!input.trim()}
          className="text-text-muted hover:text-text-primary disabled:opacity-30 p-1"
        >
          <CornerDownLeft size={12} />
        </button>
      </div>
    </div>
  );
}
