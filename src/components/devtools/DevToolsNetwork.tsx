import { useEffect, useState, useRef, useCallback } from 'react';
import { Trash2, Loader2, AlertCircle, Filter, Download, Wifi, WifiOff } from 'lucide-react';
import { cn } from '@/lib/cn';

interface NetworkRequest {
  id: string;
  url: string;
  method: string;
  statusCode: number;
  statusText: string;
  type: string;
  mimeType: string;
  size: string;
  time: number;
  startTime: number;
  domain: string;
  path: string;
  requestHeaders?: Record<string, string>;
  responseHeaders?: Record<string, string>;
  timings?: Record<string, number>;
  failed: boolean;
  errorText?: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function formatTime(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function getStatusColor(code: number): string {
  if (code >= 200 && code < 300) return 'text-green-500';
  if (code >= 300 && code < 400) return 'text-blue-500';
  if (code >= 400 && code < 500) return 'text-amber-500';
  if (code >= 500) return 'text-red-500';
  return 'text-text-muted';
}

function getTypeIcon(type: string): string {
  if (type === 'document') return '📄';
  if (type === 'stylesheet') return '🎨';
  if (type === 'script') return '⚡';
  if (type === 'image') return '🖼';
  if (type === 'font') return '🔤';
  if (type === 'xhr' || type === 'fetch') return '🔗';
  if (type === 'media') return '🎬';
  if (type === 'websocket') return '🔌';
  if (type === 'manifest') return '📋';
  return '📦';
}

export function DevToolsNetwork({ tabId, ready }: { tabId: string; ready: boolean }) {
  const [requests, setRequests] = useState<NetworkRequest[]>([]);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<NetworkRequest | null>(null);
  const [recording, setRecording] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<Map<string, Partial<NetworkRequest>>>(new Map());

  useEffect(() => {
    if (!ready) return;
    const unsub = window.bridge.onDevToolsEvent(({ method, params }) => {
      if (!recording) return;

      if (method === 'Network.requestWillBeSent') {
        const req: Partial<NetworkRequest> = {
          id: params.requestId,
          url: params.request?.url || '',
          method: params.request?.method || 'GET',
          type: params.type || 'other',
          startTime: params.timestamp || 0,
          requestHeaders: params.request?.headers,
        };
        try {
          const u = new URL(req.url || '');
          req.domain = u.hostname;
          req.path = u.pathname + u.search;
        } catch {
          req.domain = req.url || '';
          req.path = '';
        }
        pendingRef.current.set(params.requestId, req);
      }

      if (method === 'Network.responseReceived') {
        const existing = pendingRef.current.get(params.requestId) || {};
        existing.statusCode = params.response?.status || 0;
        existing.statusText = params.response?.statusText || '';
        existing.mimeType = params.response?.mimeType || '';
        existing.responseHeaders = params.response?.headers;
        existing.type = params.type || existing.type || 'other';
        pendingRef.current.set(params.requestId, existing);
      }

      if (method === 'Network.loadingFinished') {
        const existing = pendingRef.current.get(params.requestId);
        if (existing) {
          existing.size = formatBytes(params.encodedDataLength || 0);
          existing.time = params.timestamp && existing.startTime ? (params.timestamp - existing.startTime) * 1000 : 0;
          existing.failed = false;
          const req = existing as NetworkRequest;
          setRequests(prev => [req, ...prev]);
          pendingRef.current.delete(params.requestId);
        }
      }

      if (method === 'Network.loadingFailed') {
        const existing = pendingRef.current.get(params.requestId);
        if (existing) {
          existing.failed = true;
          existing.errorText = params.errorText || 'Failed';
          existing.statusCode = 0;
          existing.size = '-';
          const req = existing as NetworkRequest;
          setRequests(prev => [req, ...prev]);
          pendingRef.current.delete(params.requestId);
        }
      }
    });
    return () => unsub();
  }, [ready, recording]);

  const filtered = requests.filter(r => {
    if (!filter) return true;
    const q = filter.toLowerCase();
    return r.url.toLowerCase().includes(q) || r.method.toLowerCase().includes(q) || r.domain.toLowerCase().includes(q);
  });

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-1.5 px-3 py-1 border-b border-border-subtle/30 shrink-0">
        <button
          onClick={() => setRecording(!recording)}
          className={cn(
            "flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md font-medium transition-colors",
            recording ? "bg-green-500/10 text-green-600 dark:text-green-400" : "bg-red-500/10 text-red-600 dark:text-red-400"
          )}
        >
          {recording ? <Wifi size={10} /> : <WifiOff size={10} />}
          {recording ? 'Recording' : 'Paused'}
        </button>
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter URLs..."
          className="flex-1 max-w-[200px] bg-black/[0.04] dark:bg-white/[0.04] border border-border-subtle/30 rounded-md px-2 py-0.5 text-[11px] font-mono text-text-primary placeholder:text-text-muted/50 outline-none focus:border-accent-500/30"
        />
        <span className="text-[10px] text-text-muted ml-auto">{requests.length} requests</span>
        <button
          onClick={() => { setRequests([]); setSelected(null); }}
          className="text-text-muted hover:text-text-primary p-1 rounded ml-1"
          title="Clear"
        >
          <Trash2 size={12} />
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto font-mono text-[11px]">
          {filtered.length === 0 && (
            <div className="flex items-center justify-center h-full text-text-muted text-[11px] italic">
              {requests.length === 0 ? 'No requests captured' : 'No matching requests'}
            </div>
          )}
          {filtered.map((req) => (
            <div
              key={req.id}
              onClick={() => setSelected(req)}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 border-b border-border-subtle/10 cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors",
                selected?.id === req.id && "bg-accent-500/10",
                req.failed && "bg-red-500/5"
              )}
            >
              <span className="text-[10px] flex-none">{getTypeIcon(req.type)}</span>
              <span className={cn(
                "text-[10px] font-semibold w-8 flex-none text-center rounded px-1",
                getStatusColor(req.statusCode)
              )}>
                {req.failed ? 'FAIL' : req.statusCode || '…'}
              </span>
              <span className="text-purple-600 dark:text-purple-400 w-12 flex-none font-semibold">{req.method}</span>
              <span className="flex-1 truncate text-text-secondary">
                <span className="text-text-muted">{req.domain}</span>
                <span className="text-text-secondary">{req.path}</span>
              </span>
              <span className="text-text-muted w-16 text-right flex-none">{req.size || '…'}</span>
              <span className="text-text-muted w-16 text-right flex-none">{req.time ? formatTime(req.time) : '…'}</span>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {selected && (
          <div className="w-80 border-l border-border-subtle/30 overflow-y-auto shrink-0">
            <div className="p-3 border-b border-border-subtle/20">
              <div className="flex items-center gap-1.5 mb-2">
                <span className="text-xs font-semibold text-text-primary truncate flex-1">{selected.domain}</span>
                <button onClick={() => setSelected(null)} className="text-text-muted hover:text-text-primary">
                  <Trash2 size={11} />
                </button>
              </div>
              <div className="text-[11px] text-text-secondary break-all bg-black/[0.03] dark:bg-white/[0.03] p-2 rounded-lg">
                {selected.path}
              </div>
            </div>

            <div className="p-3 space-y-3 text-[11px]">
              <Section label="General">
                <Row label="URL" value={selected.url} />
                <Row label="Method" value={selected.method} />
                <Row label="Status" value={`${selected.statusCode} ${selected.statusText}`} />
                <Row label="Type" value={selected.mimeType || selected.type} />
                <Row label="Size" value={selected.size} />
                <Row label="Time" value={selected.time ? formatTime(selected.time) : '-'} />
              </Section>

              {selected.responseHeaders && Object.keys(selected.responseHeaders).length > 0 && (
                <Section label="Response Headers">
                  {Object.entries(selected.responseHeaders).slice(0, 15).map(([k, v]) => (
                    <Row key={k} label={k} value={v} />
                  ))}
                </Section>
              )}

              {selected.requestHeaders && Object.keys(selected.requestHeaders).length > 0 && (
                <Section label="Request Headers">
                  {Object.entries(selected.requestHeaders).slice(0, 10).map(([k, v]) => (
                    <Row key={k} label={k} value={v} />
                  ))}
                </Section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">{label}</div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2 text-[11px]">
      <span className="text-text-muted shrink-0 min-w-[80px] truncate">{label}</span>
      <span className="text-text-primary break-all">{value}</span>
    </div>
  );
}
