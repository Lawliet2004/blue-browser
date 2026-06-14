import { useState, useEffect } from 'react';
import { Trash2, Shield, Info, AlertCircle, X, Search } from 'lucide-react';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Spinner } from '@/components/shared/Spinner';
import type { CookieRecord } from '@shared/ipc-types';

interface CookieManagerModalProps {
  open: boolean;
  onClose: () => void;
  domain: string;
}

export function CookieManagerModal({ open, onClose, domain }: CookieManagerModalProps) {
  const [cookies, setCookies] = useState<CookieRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  const refresh = async () => {
    setLoading(true);
    try {
      const data = await window.bridge.getCookies({ domain });
      setCookies(data);
    } catch (err) {
      console.error('Failed to fetch cookies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) refresh();
  }, [open, domain]);

  const removeCookie = async (c: CookieRecord) => {
    const url = `http${c.secure ? 's' : ''}://${c.domain}${c.path}`;
    await window.bridge.removeCookie({ url, name: c.name });
    setCookies((prev) => prev.filter((x) => x.name !== c.name));
  };

  const removeAll = async () => {
    if (!confirm(`Are you sure you want to remove all ${cookies.length} cookies for ${domain}?`)) return;
    await window.bridge.removeCookiesForDomain(domain);
    setCookies([]);
  };

  const filtered = cookies.filter(c => 
    c.name.toLowerCase().includes(query.toLowerCase()) || 
    c.value.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Cookies for ${domain}`}
      width="md"
    >
      <div className="flex flex-col gap-4 h-[500px]">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cookies"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-border-subtle bg-black/[0.02] dark:bg-white/[0.02] text-xs outline-none focus:border-accent-500"
            />
          </div>
          <Button 
            variant="secondary" 
            size="sm" 
            onClick={removeAll}
            disabled={cookies.length === 0}
            className="text-red-500 hover:text-red-600"
          >
            Remove all
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto border border-border-subtle rounded-xl bg-black/[0.01] dark:bg-white/[0.01]">
          {loading ? (
            <div className="h-full flex items-center justify-center">
              <Spinner />
            </div>
          ) : filtered.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-text-muted gap-2">
              <Info size={24} opacity={0.5} />
              <div className="text-xs">No cookies found</div>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {filtered.map((c) => (
                <div key={c.name} className="p-3 flex items-start justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] group">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-xs text-text-primary truncate">{c.name}</span>
                      {c.httpOnly && <span className="px-1 py-0.5 rounded bg-amber-500/10 text-amber-600 text-[9px] font-bold">HttpOnly</span>}
                      {c.secure && <span className="px-1 py-0.5 rounded bg-emerald-500/10 text-emerald-600 text-[9px] font-bold">Secure</span>}
                    </div>
                    <div className="text-[10px] text-text-muted font-mono break-all line-clamp-2 bg-black/[0.03] dark:bg-white/[0.03] p-1.5 rounded mt-1">
                      {c.value}
                    </div>
                    <div className="flex gap-3 mt-2 text-[10px] text-text-secondary">
                      <span>Path: <span className="font-medium">{c.path}</span></span>
                      {c.expirationDate && (
                         <span>Expires: <span className="font-medium">{new Date(c.expirationDate * 1000).toLocaleDateString()}</span></span>
                      )}
                    </div>
                  </div>
                  <button 
                    onClick={() => removeCookie(c)}
                    className="p-1.5 rounded-md hover:bg-red-500/10 text-text-muted hover:text-red-500 opacity-0 group-hover:opacity-100 transition"
                    title="Delete cookie"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-amber-500/5 border border-amber-500/10 rounded-lg p-3 flex items-start gap-2.5">
          <AlertCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[10px] text-amber-700 dark:text-amber-300 leading-normal">
            Removing cookies may sign you out of this site or change its behavior. Some cookies are essential for the site to function correctly.
          </p>
        </div>

        <div className="flex justify-end">
          <Button onClick={onClose} variant="secondary">Done</Button>
        </div>
      </div>
    </Modal>
  );
}
