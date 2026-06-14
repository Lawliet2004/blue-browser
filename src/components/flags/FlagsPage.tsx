import { useState, useMemo } from 'react';
import { FlaskConical, AlertTriangle, Search, RotateCcw } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { EXPERIMENTAL_FLAGS, getFlag, type ExperimentalFlag } from '@shared/experimental-flags';
import { cn } from '@/lib/cn';

export function FlagsPage() {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);
  const [query, setQuery] = useState('');
  const flags = settings.experimentalFlags || {};

  const filtered = useMemo(() => {
    if (!query.trim()) return EXPERIMENTAL_FLAGS;
    const q = query.toLowerCase();
    return EXPERIMENTAL_FLAGS.filter(
      f => f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q) || f.id.includes(q)
    );
  }, [query]);

  const getFlagValue = (f: ExperimentalFlag): boolean | null => {
    if (!(f.id in flags)) return null;
    return flags[f.id];
  };

  const toggleFlag = (flagId: string) => {
    const current = flagId in flags ? flags[flagId] : null;
    let next: boolean;
    if (current === null) {
      next = !getFlag(flagId)?.defaultValue; // default → opposite
    } else if (current === true) {
      next = false;
    } else {
      // current is false → back to default
      const newFlags = { ...flags };
      delete newFlags[flagId];
      set('experimentalFlags', newFlags);
      return;
    }
    set('experimentalFlags', { ...flags, [flagId]: next });
  };

  const resetAll = () => {
    set('experimentalFlags', {});
  };

  const flagsModified = Object.keys(flags).length > 0;

  return (
    <div className="max-w-4xl mx-auto py-10 px-8">
      <div className="flex items-center gap-3 mb-2">
        <FlaskConical size={24} className="text-amber-500" />
        <h1 className="text-2xl font-semibold">Experiments</h1>
        {flagsModified && (
          <button
            onClick={resetAll}
            className="ml-auto text-xs font-medium text-accent-500 hover:text-accent-600 flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-accent-500/10 transition-colors"
          >
            <RotateCcw size={12} /> Reset all
          </button>
        )}
      </div>

      <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-5 mb-8 flex gap-3 text-amber-700 dark:text-amber-400 shadow-sm shadow-amber-500/5">
        <AlertTriangle size={20} className="flex-none mt-0.5 text-amber-500" />
        <div className="text-xs leading-relaxed">
          <p className="font-bold mb-1">WARNING: EXPERIMENTAL FEATURES AHEAD!</p>
          <p>By enabling these features, you could lose browser data or compromise your security or privacy. Flagged features are not guaranteed to be stable or maintained — they may change, break, or disappear at any time.</p>
        </div>
      </div>

      <div className="relative mb-8">
        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search flags"
          className="w-full h-11 pl-11 pr-4 rounded-xl bg-surface-elevated border border-border-subtle/60 text-sm outline-none transition focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/10"
        />
      </div>

      <div className="space-y-0.5">
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-text-muted">
            <FlaskConical size={32} className="mx-auto mb-3 opacity-20" />
            <p className="text-sm">No matching experiments</p>
          </div>
        ) : (
          filtered.map((flag) => {
            const platform = flag.platforms ? `${flag.platforms.join('/')}` : null;
            const value = getFlagValue(flag);

            return (
              <div
                key={flag.id}
                className="flex items-center gap-4 px-5 py-4 bg-surface-elevated/60 border border-border-subtle/30 first:rounded-t-xl last:rounded-b-xl transition-colors hover:bg-surface-elevated"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-text-primary">{flag.name}</span>
                    {platform && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.05] text-text-muted uppercase">
                        {platform}
                      </span>
                    )}
                    {flag.requiresRestart && (
                      <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        Restart
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">{flag.description}</p>
                </div>

                <select
                  value={value === null ? 'default' : value ? 'enabled' : 'disabled'}
                  onChange={() => toggleFlag(flag.id)}
                  aria-label={`Toggle ${flag.name} flag`}
                  className={cn(
                    'h-8 px-3 rounded-lg text-xs font-medium border outline-none cursor-pointer appearance-none pr-7',
                    value === null
                      ? 'bg-surface border-border-subtle/40 text-text-secondary'
                      : value
                        ? 'bg-accent-500/10 border-accent-500/30 text-accent-600 dark:text-accent-400'
                        : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                  )}
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`,
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'right 8px center',
                  }}
                >
                  <option value="default">Default</option>
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
