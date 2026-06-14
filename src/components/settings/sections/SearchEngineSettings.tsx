import { useMemo, useState } from 'react';
import { Check, Trash2, Plus } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { BUILTIN_SEARCH_ENGINES } from '@shared/settings-types';
import { SettingsCard } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { cn } from '@/lib/cn';

interface Props {
  searchQuery?: string;
}

const ENGINE_LOGOS: Record<string, { color: string; mark: string }> = {
  google: { color: 'linear-gradient(135deg, #4285F4, #34A853, #FBBC05, #EA4335)', mark: 'G' },
  bing: { color: 'linear-gradient(135deg, #008373, #00B294)', mark: 'b' },
  duckduckgo: { color: 'linear-gradient(135deg, #DE5833, #B83B1E)', mark: 'D' },
  ecosia: { color: 'linear-gradient(135deg, #008C45, #006830)', mark: 'E' },
  brave: { color: 'linear-gradient(135deg, #FB542B, #C43712)', mark: 'B' },
  yahoo: { color: 'linear-gradient(135deg, #6001d2, #7e1fff)', mark: 'Y' },
};

export function SearchEngineSettings({ searchQuery = '' }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);
  const customSearchEngines = useSettingsStore((s) => s.settings.customSearchEngines);
  const allEngines = useMemo(
    () => [...BUILTIN_SEARCH_ENGINES, ...(customSearchEngines ?? [])],
    [customSearchEngines],
  );
  const q = searchQuery.toLowerCase();

  const [newName, setNewName] = useState('');
  const [newKeyword, setNewKeyword] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [error, setError] = useState('');

  const filtered = q
    ? allEngines.filter((e) => e.name.toLowerCase().includes(q) || e.url.toLowerCase().includes(q))
    : allEngines;

  const handleAdd = () => {
    if (!newName.trim() || !newKeyword.trim() || !newUrl.trim()) {
      setError('All fields are required.');
      return;
    }
    if (!newUrl.includes('%s')) {
      setError('URL must contain %s search placeholder.');
      return;
    }
    setError('');
    const newEngine = {
      id: 'custom-' + Date.now(),
      name: newName.trim(),
      keyword: newKeyword.trim(),
      url: newUrl.trim(),
      builtin: false,
    };
    const updated = [...(customSearchEngines ?? []), newEngine];
    set('customSearchEngines', updated);
    setNewName('');
    setNewKeyword('');
    setNewUrl('');
  };

  const handleRemove = (id: string) => {
    const updated = (customSearchEngines ?? []).filter((e) => e.id !== id);
    set('customSearchEngines', updated);
    if (settings.searchEngineId === id) {
      set('searchEngineId', 'google');
    }
  };

  return (
    <div className="space-y-8">
      <SettingsCard
        title="Default search engine"
        description="Used in the address bar, the new tab page, and Ctrl+K."
      >
        <div className="py-4 grid grid-cols-2 gap-3">
          {filtered.map((engine) => {
            const isActive = engine.id === settings.searchEngineId;
            const logo = ENGINE_LOGOS[engine.id] || { color: 'rgb(var(--accent-500))', mark: engine.name[0] };
            return (
              <button
                key={engine.id}
                onClick={() => set('searchEngineId', engine.id)}
                className={cn(
                  'flex items-center gap-3 p-4 rounded-xl border transition duration-150 text-left',
                  'hover:shadow-soft-md',
                  isActive
                    ? 'border-accent-500 ring-2 ring-accent-500/20 bg-accent-50/40 dark:bg-accent-900/20'
                    : 'border-border-subtle bg-surface-overlay hover:bg-surface-hover',
                )}
              >
                <div
                  className="h-10 w-10 rounded-xl flex items-center justify-center text-white font-bold text-base shrink-0 shadow-soft-sm"
                  style={{ background: logo.color }}
                >
                  {logo.mark}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-text-primary truncate">{engine.name}</div>
                  <div className="text-2xs text-text-muted truncate">{engine.keyword || engine.url.replace(/^https?:\/\//, '').split('/')[0]}</div>
                </div>
                {isActive && (
                  <div className="h-5 w-5 rounded-full bg-accent-500 inline-flex items-center justify-center flex-none">
                    <Check size={12} className="text-white" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard
        title="Site search engines"
        description="Type a keyword in the address bar to search a specific site directly."
      >
        <div className="space-y-6">
          {customSearchEngines && customSearchEngines.length > 0 ? (
            <div className="border border-border-subtle rounded-xl overflow-hidden divide-y divide-border-subtle bg-surface-overlay">
              {customSearchEngines.map((engine) => (
                <div key={engine.id} className="flex items-center justify-between p-4 hover:bg-surface-hover transition-colors">
                  <div className="min-w-0 flex-1 pr-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-text-primary">{engine.name}</span>
                      <span className="text-xs bg-surface-elevated text-text-muted px-2 py-0.5 rounded-full font-mono">{engine.keyword}</span>
                    </div>
                    <div className="text-xs text-text-muted truncate font-mono mt-1">{engine.url}</div>
                  </div>
                  <button
                    onClick={() => handleRemove(engine.id)}
                    className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                    title="Remove"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-2xs text-text-muted text-center border border-dashed border-border-subtle rounded-xl">
              No custom search engines added.
            </div>
          )}

          <div className="p-4 bg-surface-overlay border border-border-subtle rounded-xl space-y-4">
            <h4 className="text-sm font-medium text-text-primary">Add custom search engine</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-3xs font-medium text-text-secondary uppercase mb-1">Search engine name</label>
                <input
                  type="text"
                  placeholder="e.g. GitHub"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-surface-elevated border border-border-subtle rounded-lg px-3 py-1.5 text-sm text-text-primary focus:outline-none focus:border-accent-500"
                />
              </div>
              <div>
                <label className="block text-3xs font-medium text-text-secondary uppercase mb-1">Keyword</label>
                <input
                  type="text"
                  placeholder="e.g. gh"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  className="w-full bg-surface-elevated border border-border-subtle rounded-lg px-3 py-1.5 text-sm text-text-primary focus:outline-none focus:border-accent-500"
                />
              </div>
              <div>
                <label className="block text-3xs font-medium text-text-secondary uppercase mb-1">URL pattern with %s</label>
                <input
                  type="text"
                  placeholder="e.g. https://github.com/search?q=%s"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  className="w-full bg-surface-elevated border border-border-subtle rounded-lg px-3 py-1.5 text-sm text-text-primary focus:outline-none focus:border-accent-500"
                />
              </div>
            </div>

            {error && <div className="text-xs text-red-500 font-medium">{error}</div>}

            <div className="flex justify-end">
              <Button onClick={handleAdd} size="sm">
                <Plus size={14} className="mr-1" />
                Add engine
              </Button>
            </div>
          </div>
        </div>
      </SettingsCard>
    </div>
  );
}
