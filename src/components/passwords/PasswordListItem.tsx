import { useState } from 'react';
import type { PasswordEntry } from '@shared/tab-types';
import { usePasswordStore } from '@/stores/passwordStore';
import { Copy, Eye, EyeOff, Trash2, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/cn';

interface Props {
  entry: PasswordEntry;
}

export function PasswordListItem({ entry }: Props) {
  const [revealed, setRevealed] = useState(false);
  const [plaintext, setPlaintext] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const deletePassword = usePasswordStore((s) => s.deletePassword);

  const copyUsername = () => {
    navigator.clipboard.writeText(entry.usernameValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const copyPassword = () => {
    if (plaintext) {
      navigator.clipboard.writeText(plaintext);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const toggleReveal = async () => {
    if (!revealed && !plaintext) {
      // Decrypt on demand — fetch the single password from the main process
      setLoading(true);
      try {
        const decrypted = await window.bridge.revealPassword(entry.id);
        if (decrypted) {
          setPlaintext(decrypted.password);
        }
      } catch {
        // reveal failed silently
      }
      setLoading(false);
    }
    setRevealed(!revealed);
  };

  const openSite = () => {
    window.bridge.navigate({
      tabId: '',
      url: entry.actionUrl || `https://${entry.origin}`,
      windowId: '',
    });
  };

  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[rgb(var(--surface-hover))] transition-colors group">
      {/* Favicon */}
      <img
        src={entry.avatarUrl || `https://www.google.com/s2/favicons?domain=${encodeURIComponent(entry.origin)}&sz=32`}
        alt=""
        className="w-8 h-8 rounded flex-shrink-0"
        onError={(e) => {
          (e.target as HTMLImageElement).src =
            'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%239ca3af"><rect width="24" height="24" rx="4"/></svg>';
        }}
      />

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium truncate">{entry.displayName || entry.origin}</span>
          <button
            onClick={openSite}
            className="opacity-0 group-hover:opacity-100 transition-opacity text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]"
            title="Open site"
          >
            <ExternalLink size={12} />
          </button>
        </div>
        <div className="flex items-center gap-2 text-xs text-[rgb(var(--text-muted))]">
          <span
            className="cursor-pointer hover:text-[rgb(var(--text-primary))] transition-colors"
            onClick={copyUsername}
            title="Copy username"
          >
            {copied && !revealed ? 'Copied!' : entry.usernameValue}
          </span>
          <span className="opacity-50">·</span>
          <span className="tracking-widest select-none">
            {loading ? '••••••••' : revealed && plaintext ? plaintext : '••••••••'}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={toggleReveal}
          disabled={loading}
          className={cn(
            'p-1.5 rounded-md hover:bg-[rgb(var(--surface-hover))] transition-colors',
            'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]',
            loading && 'animate-pulse',
          )}
          title={revealed ? 'Hide password' : 'Show password'}
        >
          {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        <button
          onClick={copyPassword}
          disabled={!plaintext}
          className={cn(
            'p-1.5 rounded-md hover:bg-[rgb(var(--surface-hover))] transition-colors',
            'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]',
          )}
          title="Copy password"
        >
          <Copy size={14} />
        </button>
        <button
          onClick={() => deletePassword(entry.id)}
          className={cn(
            'p-1.5 rounded-md hover:bg-red-500/10 transition-colors',
            'text-[rgb(var(--text-muted))] hover:text-red-500',
          )}
          title="Delete password"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
