import { useEffect, useState } from 'react';
import { usePasskeyStore } from '@/stores/passkeyStore';
import { Fingerprint, Search, Shield, Trash2, Globe, Key, Calendar, Activity, ExternalLink } from 'lucide-react';
import { Button } from '@/components/shared/Button';

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function getRpDisplayName(rpId: string): string {
  try {
    const hostname = rpId.startsWith('http') ? new URL(rpId).hostname : rpId;
    return hostname.replace(/^www\./i, '');
  } catch {
    return rpId;
  }
}

export function PasskeysPage() {
  const saved = usePasskeyStore((s) => s.saved);
  const refresh = usePasskeyStore((s) => s.refresh);
  const deletePasskey = usePasskeyStore((s) => s.deletePasskey);
  const [query, setQuery] = useState('');
  const [googleAccount, setGoogleAccount] = useState<{ name: string; email: string } | null>(null);

  useEffect(() => {
    refresh();
    window.bridge.googleGetAccount().then(setGoogleAccount).catch(() => {});
  }, [refresh]);

  const filtered = saved.filter((p) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return p.rpId.toLowerCase().includes(q) || p.userName.toLowerCase().includes(q) || p.userDisplayName.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-4xl mx-auto py-10 px-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-full bg-accent-500/10 flex items-center justify-center">
          <Fingerprint size={22} className="text-accent-500" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold text-text-primary">Passkeys</h1>
          <p className="text-sm text-text-muted">Passwordless sign-in credentials saved to this device</p>
        </div>
        {googleAccount && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-accent-500/5 border border-accent-500/15 text-2xs text-text-secondary">
            <Shield size={12} className="text-accent-500" />
            <span>Google Password Manager</span>
            <span className="text-text-muted">·</span>
            <span className="text-text-muted truncate max-w-[120px]">{googleAccount.email}</span>
          </div>
        )}
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search passkeys by site or username"
          className="w-full h-10 pl-9 pr-4 rounded-lg bg-surface-elevated border border-border-subtle/60 text-sm text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/20"
        />
      </div>

      {/* Passkey list */}
      {filtered.length > 0 ? (
        <div className="rounded-xl border border-border-subtle/60 bg-surface-elevated divide-y divide-border-subtle/40 overflow-hidden">
          {filtered.map((pk) => (
            <div key={pk.id} className="group flex items-center gap-4 px-5 py-4 hover:bg-surface-hover transition-colors">
              <div className="h-10 w-10 rounded-xl bg-accent-500/10 flex items-center justify-center text-accent-500 flex-none">
                <Fingerprint size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Globe size={12} className="text-text-muted flex-none" />
                  <span className="text-sm font-semibold text-text-primary">{getRpDisplayName(pk.rpId)}</span>
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-text-muted">
                  <span className="flex items-center gap-1">
                    <Key size={11} />
                    {pk.userDisplayName || pk.userName}
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar size={11} />
                    {formatDate(pk.createdAt)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Activity size={11} />
                    Used {pk.timesUsed} time{pk.timesUsed !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              <button
                onClick={() => deletePasskey(pk.id)}
                className="p-2 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-all"
                title="Delete passkey"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-full bg-accent-500/5 flex items-center justify-center mb-4">
            <Shield size={28} className="text-text-muted" />
          </div>
          <h2 className="text-lg font-medium text-text-primary mb-1">
            {query ? 'No matching passkeys' : 'No saved passkeys'}
          </h2>
          <p className="text-sm text-text-muted max-w-sm">
            {query
              ? 'Try a different search term.'
              : 'Passkeys allow you to sign in to sites using your fingerprint, face, or device PIN without typing a password.'}
          </p>
        </div>
      )}

      {/* Footer */}
      {saved.length > 0 && (
        <div className="flex items-center justify-center gap-3 mt-6 text-xs text-text-muted">
          <span>{saved.length} passkey{saved.length !== 1 ? 's' : ''}</span>
          {googleAccount && (
            <>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Shield size={11} className="text-accent-500" />
                Managed by Google Password Manager
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
