import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronRight, Cookie, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { IconButton } from '@/components/shared/IconButton';
import { Toggle } from '@/components/shared/Toggle';
import { SettingsCard } from '../SettingsPrimitives';
import { cn } from '@/lib/cn';
import type { CookieRecord, CookiesSetPayload } from '@shared/ipc-types';

interface Props {
  searchQuery?: string;
}

type DraftCookie = {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  session: boolean;
  expirationDate: string;
  sameSite: CookieRecord['sameSite'];
};

const EMPTY_DRAFT: DraftCookie = {
  name: '',
  value: '',
  domain: '',
  hostOnly: true,
  path: '/',
  secure: true,
  httpOnly: false,
  session: false,
  expirationDate: '',
  sameSite: 'lax',
};

export function CookieManager({ searchQuery = '' }: Props) {
  const [cookies, setCookies] = useState<CookieRecord[]>([]);
  const [filter, setFilter] = useState(searchQuery);
  const [selectedDomain, setSelectedDomain] = useState<string>('');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [draft, setDraft] = useState<DraftCookie>(EMPTY_DRAFT);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFilter(searchQuery);
  }, [searchQuery]);

  const loadCookies = async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await window.bridge.getCookies();
      setCookies(next);
      if (selectedDomain && !next.some((cookie) => cookie.domain === selectedDomain)) {
        setSelectedDomain('');
        setSelectedKey('');
        setDraft(EMPTY_DRAFT);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load cookies');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCookies();
  }, []);

  const domainGroups = useMemo(() => {
    const normalizedFilter = filter.trim().toLowerCase();
    const groups = new Map<string, CookieRecord[]>();
    for (const cookie of cookies) {
      const haystack = `${cookie.domain} ${cookie.name} ${cookie.path}`.toLowerCase();
      if (normalizedFilter && !haystack.includes(normalizedFilter)) continue;
      const group = groups.get(cookie.domain);
      if (group) group.push(cookie);
      else groups.set(cookie.domain, [cookie]);
    }
    return Array.from(groups.entries())
      .map(([domain, items]) => ({
        domain,
        cookies: items.sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.domain.localeCompare(b.domain));
  }, [cookies, filter]);

  const selectedCookies = useMemo(
    () => domainGroups.find((group) => group.domain === selectedDomain)?.cookies ?? [],
    [domainGroups, selectedDomain],
  );

  const selectedCookie = useMemo(
    () => selectedCookies.find((cookie) => cookieKey(cookie) === selectedKey),
    [selectedCookies, selectedKey],
  );

  useEffect(() => {
    if (!selectedDomain && domainGroups[0]) {
      setSelectedDomain(domainGroups[0].domain);
      return;
    }
    if (selectedDomain && !domainGroups.some((group) => group.domain === selectedDomain)) {
      setSelectedDomain(domainGroups[0]?.domain ?? '');
    }
  }, [domainGroups, selectedDomain]);

  useEffect(() => {
    if (selectedCookie) {
      setDraft(fromCookie(selectedCookie));
      return;
    }
    if (selectedCookies[0]) {
      setSelectedKey(cookieKey(selectedCookies[0]));
      return;
    }
    setSelectedKey('');
    setDraft(selectedDomain ? { ...EMPTY_DRAFT, domain: selectedDomain.replace(/^\./, '') } : EMPTY_DRAFT);
  }, [selectedCookie, selectedCookies, selectedDomain]);

  const selectCookie = (cookie: CookieRecord) => {
    setSelectedDomain(cookie.domain);
    setSelectedKey(cookieKey(cookie));
    setDraft(fromCookie(cookie));
    setError(null);
  };

  const addCookie = () => {
    setSelectedKey('');
    setDraft({ ...EMPTY_DRAFT, domain: selectedDomain.replace(/^\./, '') });
    setError(null);
  };

  const saveCookie = async () => {
    const name = draft.name.trim();
    const domain = draft.domain.trim().replace(/^https?:\/\//i, '').split('/')[0];
    const path = draft.path.trim() || '/';
    if (!name || !domain) {
      setError('Cookie name and domain are required.');
      return;
    }

    const expirationDate = draft.session
      ? undefined
      : draft.expirationDate
        ? Math.floor(new Date(draft.expirationDate).getTime() / 1000)
        : undefined;

    if (!draft.session && draft.expirationDate && Number.isNaN(expirationDate)) {
      setError('Expiration date is invalid.');
      return;
    }

    const payload: CookiesSetPayload = {
      url: `${draft.secure ? 'https' : 'http'}://${domain}${path.startsWith('/') ? path : `/${path}`}`,
      name,
      value: draft.value,
      domain: draft.hostOnly ? undefined : domain,
      path: path.startsWith('/') ? path : `/${path}`,
      secure: draft.secure,
      httpOnly: draft.httpOnly,
      expirationDate,
      sameSite: draft.sameSite,
    };

    setSaving(true);
    setError(null);
    try {
      await window.bridge.setCookie(payload);
      await loadCookies();
      setSelectedDomain(domain);
      setSelectedKey(`${name}|${payload.path}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save cookie');
    } finally {
      setSaving(false);
    }
  };

  const removeSelectedCookie = async () => {
    const cookie = selectedCookie;
    if (!cookie) return;
    await removeCookie(cookie);
  };

  const removeCookie = async (cookie: CookieRecord) => {
    setError(null);
    try {
      await window.bridge.removeCookie({
        url: cookieUrl(cookie),
        name: cookie.name,
      });
      await loadCookies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete cookie');
    }
  };

  const removeDomain = async () => {
    if (!selectedDomain) return;
    setError(null);
    try {
      await window.bridge.removeCookiesForDomain(selectedDomain);
      await loadCookies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete site cookies');
    }
  };

  const clearAll = async () => {
    setError(null);
    try {
      await window.bridge.clearAllCookies();
      await loadCookies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear cookies');
    }
  };

  return (
    <div className="space-y-8">
      <SettingsCard
        title="All site data and permissions"
        description="View and manage cookies stored by individual sites."
        className="overflow-hidden"
      >
        <div className="py-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Search sites"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-overlay text-sm outline-none focus-ring"
              />
            </div>
            <IconButton size="lg" onClick={loadCookies} disabled={loading} aria-label="Reload cookies">
              <RefreshCw size={16} className={cn(loading && 'animate-spin')} />
            </IconButton>
            <Button variant="danger" size="sm" onClick={clearAll} disabled={cookies.length === 0}>
              <Trash2 size={14} /> Remove all
            </Button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid min-h-[520px] grid-cols-[240px_minmax(0,1fr)] overflow-hidden rounded-xl border border-border-subtle bg-surface-overlay">
            <div className="border-r border-border-subtle overflow-y-auto">
              {domainGroups.length === 0 ? (
                <div className="p-5 text-sm text-text-muted">No cookies found</div>
              ) : (
                domainGroups.map((group) => (
                  <button
                    key={group.domain}
                    onClick={() => {
                      setSelectedDomain(group.domain);
                      setSelectedKey(cookieKey(group.cookies[0]));
                    }}
                    className={cn(
                      'w-full min-h-14 px-3 py-2 text-left flex items-center gap-3 border-b border-border-subtle transition-colors',
                      selectedDomain === group.domain ? 'bg-surface-elevated' : 'hover:bg-surface-hover',
                    )}
                  >
                    <Cookie size={16} className="flex-none text-text-secondary" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm text-text-primary">{group.domain.replace(/^\./, '')}</div>
                      <div className="text-2xs text-text-muted">{group.cookies.length} cookies</div>
                    </div>
                    <ChevronRight size={14} className="flex-none text-text-muted" />
                  </button>
                ))
              )}
            </div>

            <div className="min-w-0 overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-text-primary">
                    {selectedDomain ? selectedDomain.replace(/^\./, '') : 'Cookies'}
                  </div>
                  <div className="text-2xs text-text-muted">{selectedCookies.length} stored cookies</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={addCookie}>
                    <Plus size={14} /> Add
                  </Button>
                  <Button variant="danger" size="sm" onClick={removeDomain} disabled={!selectedDomain}>
                    <Trash2 size={14} /> Remove site
                  </Button>
                </div>
              </div>

              <div className="grid h-[calc(100%-57px)] grid-cols-[220px_minmax(0,1fr)]">
                <div className="overflow-y-auto border-r border-border-subtle">
                  {selectedCookies.map((cookie) => (
                    <button
                      key={cookieKey(cookie)}
                      onClick={() => selectCookie(cookie)}
                      className={cn(
                        'w-full px-3 py-3 text-left border-b border-border-subtle transition-colors',
                        selectedKey === cookieKey(cookie) ? 'bg-surface-elevated' : 'hover:bg-surface-hover',
                      )}
                    >
                      <div className="truncate text-sm text-text-primary">{cookie.name}</div>
                      <div className="truncate text-2xs text-text-muted">{cookie.path}</div>
                    </button>
                  ))}
                </div>

                <div className="overflow-y-auto p-4">
                  <div className="space-y-4">
                    <Field label="Name">
                      <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Value">
                      <textarea
                        value={draft.value}
                        onChange={(event) => setDraft({ ...draft, value: event.target.value })}
                        className={cn(inputClass, 'min-h-24 py-2 resize-y')}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Domain">
                        <input value={draft.domain} onChange={(event) => setDraft({ ...draft, domain: event.target.value })} className={inputClass} />
                      </Field>
                      <Field label="Path">
                        <input value={draft.path} onChange={(event) => setDraft({ ...draft, path: event.target.value })} className={inputClass} />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="SameSite">
                        <select
                          value={draft.sameSite ?? 'unspecified'}
                          onChange={(event) => setDraft({ ...draft, sameSite: event.target.value as CookieRecord['sameSite'] })}
                          className={inputClass}
                        >
                          <option value="unspecified">Unspecified</option>
                          <option value="lax">Lax</option>
                          <option value="strict">Strict</option>
                          <option value="no_restriction">None</option>
                        </select>
                      </Field>
                      <Field label="Expires">
                        <input
                          type="datetime-local"
                          value={draft.expirationDate}
                          disabled={draft.session}
                          onChange={(event) => setDraft({ ...draft, expirationDate: event.target.value })}
                          className={inputClass}
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Flag label="Secure" checked={draft.secure} onChange={(value) => setDraft({ ...draft, secure: value })} />
                      <Flag label="HttpOnly" checked={draft.httpOnly} onChange={(value) => setDraft({ ...draft, httpOnly: value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Flag label="Host only" checked={draft.hostOnly} onChange={(value) => setDraft({ ...draft, hostOnly: value })} />
                      <Flag label="Session" checked={draft.session} onChange={(value) => setDraft({ ...draft, session: value })} />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <Button variant="secondary" onClick={removeSelectedCookie} disabled={!selectedCookie}>
                        <Trash2 size={15} /> Delete
                      </Button>
                      <Button onClick={saveCookie} disabled={saving}>
                        {saving ? 'Saving...' : 'Save'}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </SettingsCard>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-2xs font-medium uppercase text-text-muted">{label}</span>
      {children}
    </label>
  );
}

function Flag({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg bg-surface-elevated px-3 text-sm text-text-primary">
      {label}
      <Toggle checked={checked} onChange={onChange} />
    </label>
  );
}

const inputClass =
  'h-10 w-full rounded-lg bg-surface-elevated px-3 text-sm text-text-primary outline-none focus-ring disabled:opacity-50';

function cookieKey(cookie: CookieRecord): string {
  return `${cookie.name}|${cookie.path}`;
}

function cookieUrl(cookie: CookieRecord): string {
  const domain = cookie.domain.replace(/^\./, '');
  const path = cookie.path.startsWith('/') ? cookie.path : `/${cookie.path}`;
  return `${cookie.secure ? 'https' : 'http'}://${domain}${path}`;
}

function fromCookie(cookie: CookieRecord): DraftCookie {
  return {
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain.replace(/^\./, ''),
    hostOnly: cookie.hostOnly,
    path: cookie.path || '/',
    secure: cookie.secure,
    httpOnly: cookie.httpOnly,
    session: cookie.session,
    expirationDate: cookie.expirationDate ? toDateTimeLocal(cookie.expirationDate) : '',
    sameSite: cookie.sameSite ?? 'unspecified',
  };
}

function toDateTimeLocal(epochSeconds: number): string {
  const date = new Date(epochSeconds * 1000);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}
