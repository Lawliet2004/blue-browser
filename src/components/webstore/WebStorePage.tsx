import { useEffect, useState, useCallback } from 'react';
import { Search, Star, Download, ChevronLeft, Puzzle, ExternalLink, Loader2, ArrowLeft, Tag, Users, Clock, ShieldCheck, ShoppingCart, Grid3X3, Sparkles, TrendingUp, Loader, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { cn } from '@/lib/cn';
import type { WebStoreItem } from '@shared/ipc-types';

const FEATURED_IDS = [
  'cjpalhdlnbpafiamejdnhcphjbkeiagm',
  'nngceckbapebfimnlniiiahkandclblb',
  'aapbdbdomjkkjkaonfhkkikfgjllcleb',
  'dbepggeogbaibhgnhhndojpepiihcmeb',
  'ghbmnnjooekpmoecnnnilnnbdlolhkhi',
  'gighmmpiobklfepjocnamgkkbiglidom',
  'fmkadmapgofadopljbjfkapdkoienihi',
  'lmhkpmbekcpmknklioeibfkpmmfibljd',
  'nkbihfbeogaeaoehlefnkodbefgpgknn',
  'cfhdojbkjhnklbpkdaibdccddilifddb',
  'eimadpbcbfnmbkopoojfekhnkhdbieeh',
  'mnjggcdmjaehgmhibmmhmmmdidchnhdo',
];

const CATEGORIES = [
  { id: 'productivity', label: 'Productivity', icon: '✓' },
  { id: 'developer-tools', label: 'Developer Tools', icon: '</>' },
  { id: 'security-privacy', label: 'Security & Privacy', icon: '🛡' },
  { id: 'accessibility', label: 'Accessibility', icon: '♿' },
  { id: 'fun', label: 'Fun', icon: '🎮' },
  { id: 'shopping', label: 'Shopping', icon: '🛒' },
  { id: 'social-communication', label: 'Social', icon: '💬' },
  { id: 'news-weather', label: 'News & Weather', icon: '📰' },
  { id: 'photos', label: 'Photos', icon: '📷' },
  { id: 'search-tools', label: 'Search Tools', icon: '🔍' },
];

function formatUsers(users: string): string {
  if (!users) return '';
  const n = parseInt(users.replace(/[^0-9.]/g, ''));
  if (isNaN(n)) return users;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return users;
}

function ExtensionCard({ item, onSelect, onInstall, installing }: {
  item: WebStoreItem;
  onSelect: () => void;
  onInstall: (id: string, name: string) => void;
  installing: boolean;
}) {
  return (
    <div
      onClick={onSelect}
      className="group flex gap-4 p-4 rounded-2xl bg-surface-elevated border border-border-subtle/50 hover:border-border-subtle hover:shadow-soft-md transition duration-200 cursor-pointer"
    >
      <div className="h-16 w-16 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center flex-none ring-1 ring-black/5 dark:ring-white/5 overflow-hidden">
        {item.iconUrl ? (
          <img src={item.iconUrl} alt={item.name} className="w-full h-full object-contain" />
        ) : (
          <Puzzle size={28} className="text-text-secondary opacity-40" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-[15px] text-text-primary truncate">{item.name}</h3>
            <p className="text-[12px] text-text-muted truncate">{item.author || 'Unknown'}</p>
          </div>
          <Button
            size="sm"
            variant={installing ? 'secondary' : 'primary'}
            className={cn(
              "rounded-full shrink-0 text-[11px] h-8 px-4 font-semibold",
              installing && "opacity-70"
            )}
            onClick={(e) => { e.stopPropagation(); onInstall(item.id, item.name); }}
            disabled={installing}
          >
            {installing ? <Loader2 size={12} className="animate-spin mr-1" /> : <Download size={12} className="mr-1" />}
            {installing ? '' : 'Add'}
          </Button>
        </div>
        <p className="text-[12px] text-text-secondary mt-1.5 line-clamp-2 leading-relaxed">
          {item.shortDescription || item.description || 'No description available.'}
        </p>
        <div className="flex items-center gap-3 mt-2 text-[11px] text-text-muted">
          {item.rating > 0 && (
            <span className="flex items-center gap-1">
              <Star size={11} className="text-amber-500 fill-amber-500" />
              {item.rating.toFixed(1)}
            </span>
          )}
          {item.users && (
            <span className="flex items-center gap-1">
              <Users size={11} />
              {formatUsers(item.users)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ExtensionDetail({ item, onBack, onInstall, installed }: {
  item: WebStoreItem;
  onBack: () => void;
  onInstall: (id: string, name: string) => void;
  installed: boolean;
}) {
  const [installing, setInstalling] = useState(false);

  const handleInstall = async () => {
    setInstalling(true);
    try {
      await onInstall(item.id, item.name);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary mb-6 transition-colors"
      >
        <ArrowLeft size={16} /> Back to store
      </button>

      <div className="flex gap-6 mb-8">
        <div className="h-24 w-24 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center flex-none ring-1 ring-black/5 dark:ring-white/5 overflow-hidden">
          {item.iconUrl ? (
            <img src={item.iconUrl} alt={item.name} className="w-full h-full object-contain" />
          ) : (
            <Puzzle size={44} className="text-text-secondary opacity-40" />
          )}
        </div>
        <div className="flex-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-text-primary">{item.name}</h1>
              <p className="text-sm text-text-muted mt-0.5">{item.author || 'Unknown'}</p>
            </div>
            <Button
              size="md"
              variant={installed ? 'secondary' : 'primary'}
              className="rounded-full shrink-0"
              onClick={handleInstall}
              disabled={installed || installing}
            >
              {installed ? (
                <><CheckCircle2 size={14} className="mr-1.5 text-green-500" /> Installed</>
              ) : installing ? (
                <><Loader2 size={14} className="animate-spin mr-1.5" /> Installing...</>
              ) : (
                <><Download size={14} className="mr-1.5" /> Add to Chrome Clone</>
              )}
            </Button>
          </div>
          <div className="flex items-center gap-4 mt-3 text-sm text-text-secondary">
            {item.rating > 0 && (
              <span className="flex items-center gap-1">
                <Star size={14} className="text-amber-500 fill-amber-500" />
                <span className="font-semibold text-text-primary">{item.rating.toFixed(1)}</span>
                <span className="text-text-muted">({item.ratingCount})</span>
              </span>
            )}
            {item.users && (
              <span className="flex items-center gap-1">
                <Users size={14} />
                {formatUsers(item.users)} users
              </span>
            )}
            {item.version && (
              <span className="flex items-center gap-1">
                <Tag size={14} />
                v{item.version}
              </span>
            )}
            {item.lastUpdated && (
              <span className="flex items-center gap-1">
                <Clock size={14} />
                Updated {new Date(item.lastUpdated).toLocaleDateString()}
              </span>
            )}
            {item.size && (
              <span>{item.size}</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-6">
          <section className="bg-surface-elevated rounded-2xl border border-border-subtle/50 p-6">
            <h2 className="text-lg font-semibold mb-3">Description</h2>
            <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
              {item.description || 'No description provided.'}
            </p>
          </section>

          {item.screenshots.length > 0 && (
            <section className="bg-surface-elevated rounded-2xl border border-border-subtle/50 p-6">
              <h2 className="text-lg font-semibold mb-3">Screenshots</h2>
              <div className="grid grid-cols-2 gap-3">
                {item.screenshots.slice(0, 4).map((url, i) => (
                  <div key={i} className="rounded-xl overflow-hidden border border-border-subtle/30 bg-black/[0.02] dark:bg-white/[0.02]">
                    <img src={url} alt={`Screenshot ${i + 1}`} className="w-full h-40 object-cover" />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="space-y-4">
          {item.permissions.length > 0 && (
            <section className="bg-surface-elevated rounded-2xl border border-border-subtle/50 p-5">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <ShieldCheck size={14} className="text-accent-500" />
                Permissions
              </h3>
              <div className="space-y-1.5">
                {item.permissions.slice(0, 10).map((p) => (
                  <div key={p} className="text-[12px] text-text-secondary font-mono truncate bg-black/[0.03] dark:bg-white/[0.03] px-2 py-1 rounded-lg">
                    {p}
                  </div>
                ))}
                {item.permissions.length > 10 && (
                  <p className="text-[11px] text-text-muted">+{item.permissions.length - 10} more</p>
                )}
              </div>
            </section>
          )}

          {item.homepageUrl && (
            <section className="bg-surface-elevated rounded-2xl border border-border-subtle/50 p-5">
              <h3 className="text-sm font-semibold mb-2">Links</h3>
              <a
                href={item.homepageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-sm text-accent-500 hover:underline"
              >
                <ExternalLink size={12} /> Homepage
              </a>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export function WebStorePage() {
  const [items, setItems] = useState<WebStoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [selectedItem, setSelectedItem] = useState<WebStoreItem | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [installing, setInstalling] = useState<string | null>(null);
  const [installedIds, setInstalledIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');

  const loadFeatured = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await window.bridge.webstoreGetFeatured();
      setItems(results.filter(r => r.name));
    } catch (err) {
      setError('Failed to load featured extensions. Check your internet connection.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeatured();
    window.bridge.getExtensions().then((exts) => {
      setInstalledIds(new Set(exts.map((e: any) => e.id)));
    });
  }, [loadFeatured]);

  const handleSearch = async () => {
    if (!query.trim()) {
      loadFeatured();
      return;
    }
    setSearching(true);
    setError('');
    setActiveCategory(null);
    try {
      const results = await window.bridge.webstoreSearch(query);
      setItems(results.filter(r => r.name));
    } catch (err) {
      setError('Search failed. Try again later.');
    } finally {
      setSearching(false);
    }
  };

  const handleCategorySelect = async (catId: string) => {
    setActiveCategory(catId === activeCategory ? null : catId);
    setSelectedItem(null);
    setQuery('');
    setError('');
    if (catId === activeCategory) {
      loadFeatured();
      return;
    }
    setSearching(true);
    try {
      const results = await window.bridge.webstoreGetByCategory(catId);
      setItems(results.filter(r => r.name));
    } catch {
      setError('Failed to load category.');
    } finally {
      setSearching(false);
    }
  };

  const handleInstall = async (id: string, name: string) => {
    setInstalling(id);
    try {
      await window.bridge.webstoreInstall(id, name);
      setInstalledIds(prev => new Set(prev).add(id));
    } catch (err: any) {
      console.error('Install failed:', err);
    } finally {
      setInstalling(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  if (selectedItem) {
    return (
      <div className="max-w-6xl mx-auto py-8 px-8">
        <ExtensionDetail
          item={selectedItem}
          onBack={() => setSelectedItem(null)}
          onInstall={handleInstall}
          installed={installedIds.has(selectedItem.id)}
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-8 px-8">
      <div className="flex items-center gap-3 mb-6">
        <ShoppingCart size={24} className="text-accent-500" />
        <div>
          <h1 className="text-2xl font-semibold">Chrome Web Store</h1>
          <p className="text-sm text-text-muted">Discover extensions to enhance your browsing</p>
        </div>
      </div>

      <div className="relative mb-6">
        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search extensions..."
          className="w-full h-12 pl-11 pr-4 rounded-2xl bg-surface-elevated border border-border-subtle/60 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-500/50 focus:ring-1 focus:ring-accent-500/20 transition"
        />
      </div>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-none">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => handleCategorySelect(cat.id)}
            className={cn(
              "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium whitespace-nowrap transition",
              activeCategory === cat.id
                ? "bg-accent-500/15 text-accent-600 dark:text-accent-400 border border-accent-500/20"
                : "bg-surface-elevated text-text-secondary border border-border-subtle/40 hover:border-border-subtle hover:text-text-primary"
            )}
          >
            <span className="text-[14px]">{cat.icon}</span>
            {cat.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 mb-6 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-sm">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {(loading || searching) ? (
        <div className="flex items-center justify-center py-20 text-text-muted">
          <Loader2 size={24} className="animate-spin mr-3" />
          <span>{searching ? 'Searching...' : 'Loading extensions...'}</span>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-20 text-text-muted border-2 border-dashed border-border-subtle/40 rounded-3xl">
          <Puzzle size={40} className="mx-auto mb-3 opacity-20" />
          <div className="text-sm font-medium text-text-secondary">No extensions found</div>
          <p className="text-xs mt-1">Try a different search or category.</p>
        </div>
      ) : (
        <div>
          {!query && !activeCategory && (
            <div className="flex items-center gap-2 mb-4">
              <Sparkles size={16} className="text-accent-500" />
              <h2 className="text-sm font-semibold text-text-secondary">Featured Extensions</h2>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map((item) => (
              <ExtensionCard
                key={item.id}
                item={item}
                onSelect={() => setSelectedItem(item)}
                onInstall={handleInstall}
                installing={installing === item.id}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
