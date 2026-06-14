import { useEffect, useState } from 'react';
import { usePasswordStore } from '@/stores/passwordStore';
import { PasswordListItem } from './PasswordListItem';
import { KeyRound, Search, Shield, Plus } from 'lucide-react';

export function PasswordsPage() {
  const saved = usePasswordStore((s) => s.saved);
  const refresh = usePasswordStore((s) => s.refresh);
  const search = usePasswordStore((s) => s.search);
  const [query, setQuery] = useState('');

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleSearch = (q: string) => {
    setQuery(q);
    search(q);
  };

  return (
    <div className="max-w-4xl mx-auto py-10 px-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-full bg-[rgb(var(--accent-500))]/10 flex items-center justify-center">
          <KeyRound size={22} className="text-[rgb(var(--accent-500))]" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-[rgb(var(--text-primary))]">Password Manager</h1>
          <p className="text-sm text-[rgb(var(--text-muted))]">Manage your saved passwords</p>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--text-muted))]" />
        <input
          type="text"
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Search passwords"
          className="w-full h-10 pl-9 pr-4 rounded-lg bg-[rgb(var(--surface))] border border-[rgb(var(--border-default))] text-sm text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-muted))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--accent-500))]/20 focus:border-[rgb(var(--accent-500))]/50 transition-shadow"
        />
      </div>

      {/* Password list */}
      {saved.length > 0 ? (
        <div className="rounded-xl border border-[rgb(var(--border-default))] bg-[rgb(var(--surface-elevated))] divide-y divide-[rgb(var(--border-default))]/50 overflow-hidden">
          {saved.map((entry) => (
            <PasswordListItem key={entry.id} entry={entry} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-full bg-[rgb(var(--accent-500))]/5 flex items-center justify-center mb-4">
            <Shield size={28} className="text-[rgb(var(--text-muted))]" />
          </div>
          <h2 className="text-lg font-medium text-[rgb(var(--text-primary))] mb-1">
            {query ? 'No matching passwords' : 'No saved passwords'}
          </h2>
          <p className="text-sm text-[rgb(var(--text-muted))] max-w-sm">
            {query
              ? 'Try a different search term.'
              : 'Passwords you save will appear here. Sign in to sites and Chrome will offer to save your passwords.'}
          </p>
        </div>
      )}

      {/* Password count */}
      {saved.length > 0 && (
        <p className="text-xs text-[rgb(var(--text-muted))] mt-4 text-center">
          {saved.length} saved password{saved.length !== 1 ? 's' : ''}
        </p>
      )}
    </div>
  );
}
