import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { Lock, Globe, Search, ShieldAlert, Shield, ShieldOff, BookOpen } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useBrowserStore } from '@/stores/browserStore';
import { useActiveTab } from '@/hooks/useActiveTab';
import { useSettingsStore, useSearchEngine } from '@/stores/settingsStore';
import { BUILTIN_SEARCH_ENGINES } from '@shared/settings-types';
import { OmniboxSuggestions } from './OmniboxSuggestions';
import { resolveInputClient } from '@/lib/resolveInput';
import { stripProtocolForDisplay, isInternalUrl, isSecureUrl } from '@/lib/url';
import { cn } from '@/lib/cn';
import type { OmniboxSuggestion } from '@shared/tab-types';
import { SitePermissionsPopover } from './SitePermissionsPopover';

export function Omnibox() {
  const activeTab = useActiveTab();
  const adBlockingEnabled = useSettingsStore((s) => s.settings.adBlockingEnabled);
  const searchEngine = useSearchEngine();


  const [focused, setFocused] = useState(false);
  const [shieldsOpen, setShieldsOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [value, setValue] = useState('');
  const [suggestions, setSuggestions] = useState<OmniboxSuggestion[]>([]);
  const [highlight, setHighlight] = useState(-1);
  const [siteShieldsActive, setSiteShieldsActive] = useState<boolean | null>(null);

  const isShieldActive = siteShieldsActive !== null ? siteShieldsActive : adBlockingEnabled;

  const origin = useMemo(() => {
    if (activeTab?.url) {
      try {
        return new URL(activeTab.url).hostname;
      } catch {
        return '';
      }
    }
    return '';
  }, [activeTab?.url]);

  const refreshSiteShields = async () => {
    if (!origin) return;
    try {
      const rows = await window.bridge.getSitePermissions({ origin });
      const adblockRow = rows.find(r => r.permission === 'adblock');
      if (adblockRow) {
        setSiteShieldsActive(adblockRow.setting === 'allow');
      } else {
        setSiteShieldsActive(null);
      }
    } catch (err) {
      console.error('Failed to get shields permission:', err);
    }
  };

  useEffect(() => {
    refreshSiteShields();
  }, [origin]);

  useEffect(() => {
    if (shieldsOpen) {
      refreshSiteShields();
    }
  }, [shieldsOpen, origin]);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusSelectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  // Sync display value to active tab URL when not focused
  useEffect(() => {
    if (!focused && activeTab) {
      setValue(isInternalUrl(activeTab.url) ? '' : stripProtocolForDisplay(activeTab.url));
    }
  }, [activeTab?.url, focused]);

  const fetchSuggestions = (q: string) => {
    requestIdRef.current += 1;
    const requestId = requestIdRef.current;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!q.trim()) {
      setSuggestions([]);
      setHighlight(-1);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const result = await window.bridge.omniboxSuggest(q);
      if (requestId !== requestIdRef.current) return;
      setSuggestions(result);
      setHighlight(-1);
    }, 150);
  };

  const navigateTo = useCallback((url: string) => {
    if (!activeTab) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);

    setFocused(false);
    setSuggestions([]);
    setValue(isInternalUrl(url) ? '' : stripProtocolForDisplay(url));

    if (isInternalUrl(url)) {
      useBrowserStore.getState().updateTab(activeTab.id, {
        url,
        isInternal: true,
        loading: false,
        title: url === 'chrome://terminal' ? 'Command Prompt' : activeTab.title,
      });
      window.bridge.navigate({ tabId: activeTab.id, url, windowId: window.bridge.windowId }).catch((err) => console.error('Navigation failed:', err));
    } else {
      window.bridge.navigate({ tabId: activeTab.id, url, windowId: window.bridge.windowId }).catch((err) => console.error('Navigation failed:', err));
      useBrowserStore.getState().updateTab(activeTab.id, { url, isInternal: false, loading: true });
    }
  }, [activeTab]);

  const handleSelect = useCallback((s: OmniboxSuggestion) => {
    navigateTo(s.url);
  }, [navigateTo]);

  const toggleShields = async () => {
    if (!origin || !activeTab) return;
    const nextState = !isShieldActive;
    setSiteShieldsActive(nextState);
    try {
      await window.bridge.setSitePermission({
        origin,
        permission: 'adblock',
        setting: nextState ? 'allow' : 'block'
      });
      window.bridge.reload(activeTab.id);
    } catch (err) {
      console.error('Failed to set shields permission:', err);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (highlight >= 0 && suggestions[highlight]) {
        navigateTo(suggestions[highlight].url);
        return;
      }
      const url = resolveInputClient(value, searchEngine);
      navigateTo(url);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => Math.min(suggestions.length - 1, h + 1));
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(-1, h - 1));
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      inputRef.current?.blur();
      if (activeTab) {
        setValue(isInternalUrl(activeTab.url) ? '' : stripProtocolForDisplay(activeTab.url));
      }
    }
  };

  const url = activeTab?.url || '';
  const isHttps = isSecureUrl(url);
  const isHttp = /^http:\/\//i.test(url);

  let LeadingIcon = Globe;
  let leadingClass = 'text-text-secondary';
  if (focused || isInternalUrl(url) || !url) {
    LeadingIcon = Search;
    leadingClass = 'text-text-secondary';
  } else if (isHttps) {
    LeadingIcon = Lock;
    leadingClass = 'text-emerald-600';
  } else if (isHttp) {
    LeadingIcon = ShieldAlert;
    leadingClass = 'text-amber-600';
  }

  return (
    <div className="w-full relative no-drag flex justify-center">
      <div
        className={cn(
          'flex items-center h-10 rounded-full pl-2.5 pr-2 gap-2 max-w-3xl w-full',
          'transition-colors transition-shadow duration-200 ease-smooth',
          focused
            ? 'bg-surface-elevated shadow-soft-md ring-2 ring-accent-500 ring-offset-0'
            : 'bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]',
        )}
      >
        {(!focused && !isInternalUrl(url) && url) ? (
          <div className="relative flex items-center flex-none">
            <button
              onClick={() => setPermissionsOpen(!permissionsOpen)}
              className={cn(
                "p-1 rounded-md transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.08]",
                leadingClass
              )}
              title="View site information"
            >
              <LeadingIcon size={15} strokeWidth={2} />
            </button>
            <AnimatePresence>
              {permissionsOpen && (
                <SitePermissionsPopover
                  url={url}
                  onClose={() => setPermissionsOpen(false)}
                />
              )}
            </AnimatePresence>
          </div>
        ) : (
          <LeadingIcon size={15} className={cn('flex-none', leadingClass)} strokeWidth={2} />
        )}

        <input
          id="omnibox-input"
          ref={inputRef}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            fetchSuggestions(e.target.value);
          }}
          onFocus={() => {
            setFocused(true);
            // Show full URL when focused, then select all
            const focusUrl = activeTab && !isInternalUrl(activeTab.url) ? activeTab.url : '';
            if (focusUrl) setValue(focusUrl);
            if (focusSelectTimeoutRef.current) clearTimeout(focusSelectTimeoutRef.current);
            focusSelectTimeoutRef.current = setTimeout(() => inputRef.current?.select(), 0);
            if ((focusUrl || value).trim()) fetchSuggestions(focusUrl || value);
          }}
          onBlur={() => {
            // small delay so suggestion clicks register
            if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
            blurTimeoutRef.current = setTimeout(() => {
              setFocused(false);
              setSuggestions([]);
              if (activeTab) {
                setValue(isInternalUrl(activeTab.url) ? '' : stripProtocolForDisplay(activeTab.url));
              }
            }, 120);
          }}
          onKeyDown={onKeyDown}
          placeholder={focused ? 'Search Google or type a URL' : 'Search Google or type a URL'}
          spellCheck={false}
          className={cn(
            'flex-1 bg-transparent border-0 outline-none text-[13px]',
            'text-text-primary placeholder:text-text-muted',
            'selection:bg-accent-500/30',
          )}
          aria-label="Address and search bar"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={focused && suggestions.length > 0}
          aria-controls="omnibox-suggestions-listbox"
          aria-haspopup="listbox"
          aria-activedescendant={highlight >= 0 ? `omnibox-option-${highlight}` : undefined}
        />

        {activeTab?.zoomFactor && activeTab.zoomFactor !== 1 && (
          <button
            onClick={() => {
              window.bridge.setZoom({ tabId: activeTab.id, factor: 1, windowId: window.bridge.windowId });
              useBrowserStore.getState().updateTab(activeTab.id, { zoomFactor: 1 });
            }}
            className="px-2 py-0.5 rounded-full bg-accent-50 dark:bg-accent-900/30 text-2xs text-accent-700 dark:text-accent-200 font-medium tabular-nums hover:bg-accent-100 flex-none"
            title="Reset zoom"
          >
            {Math.round(activeTab.zoomFactor * 100)}%
          </button>
        )}

        {activeTab && !isInternalUrl(activeTab.url) && (
          <div className="relative flex items-center flex-none gap-0.5">
            <button
              onClick={(e) => {
                e.stopPropagation();
                const readerUrl = `chrome://reader?url=${encodeURIComponent(activeTab.url)}`;
                navigateTo(readerUrl);
              }}
              className="p-1.5 rounded-full text-text-muted hover:text-text-primary hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors duration-150"
              title="Enter Reader Mode"
            >
              <BookOpen size={15} />
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                setShieldsOpen(!shieldsOpen);
              }}
              className={cn(
                "p-1.5 rounded-full flex items-center gap-1.5 transition-colors duration-150",
                isShieldActive 
                  ? "text-accent-500 hover:bg-accent-500/10" 
                  : "text-text-muted hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              )}
              title={`Shields is ${isShieldActive ? 'On' : 'Off'} (${activeTab.blockedCount || 0} blocked)`}
            >
              {isShieldActive ? (
                <Shield size={15} className="fill-accent-500/10" />
              ) : (
                <ShieldOff size={15} />
              )}
              {activeTab.blockedCount !== undefined && activeTab.blockedCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-accent-500/20 text-accent-700 dark:text-accent-200 leading-none">
                  {activeTab.blockedCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {shieldsOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-40 bg-transparent" 
                    onClick={() => setShieldsOpen(false)} 
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
                    className="absolute right-0 top-full mt-2.5 z-50 w-72 rounded-xl bg-surface-elevated/95 backdrop-blur-xl shadow-soft-xl p-4 text-text-primary text-left"
                  >
                    <div className="flex items-center gap-2 mb-3">
                      <Shield className="text-accent-500 fill-accent-500/10" size={18} />
                      <span className="font-semibold text-sm">Adblocker Shields</span>
                    </div>

                    <div className="text-xs text-text-secondary mb-4 break-all bg-black/[0.02] dark:bg-white/[0.02] p-2 rounded-lg">
                      Site: <span className="font-mono text-[11px] text-text-primary">{new URL(activeTab.url).hostname}</span>
                    </div>

                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs text-text-secondary font-medium">Shields Active</span>
                      <button
                        onClick={toggleShields}
                        className={cn(
                          "relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                          isShieldActive ? "bg-accent-500" : "bg-black/[0.15] dark:bg-white/[0.15]"
                        )}
                      >
                        <span
                          className={cn(
                            "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                            isShieldActive ? "translate-x-4" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>

                    <div className="mt-3 pt-3 bg-black/[0.03] dark:bg-white/[0.03] -mx-4 -mb-4 p-4 rounded-b-xl flex flex-col gap-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-text-secondary">Blocked on page:</span>
                        <span className="font-bold font-mono text-accent-500 text-sm">{activeTab.blockedCount || 0}</span>
                      </div>
                      <p className="text-[10px] text-text-muted leading-normal mt-0.5">
                        Protects your privacy by intercepting trackers and advertisements.
                      </p>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {focused && suggestions.length > 0 && (
        <OmniboxSuggestions
          suggestions={suggestions}
          highlight={highlight}
          onHover={setHighlight}
          onSelect={handleSelect}
          query={value}
        />
      )}
    </div>
  );
}
