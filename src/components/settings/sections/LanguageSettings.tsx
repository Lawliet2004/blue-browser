import { useEffect, useState } from 'react';
import { useSettingsStore } from '@/stores/settingsStore';
import { Toggle } from '@/components/shared/Toggle';
import { Select } from '@/components/shared/Select';
import { SPELLCHECK_LANGUAGES } from '@shared/settings-types';
import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';

const COMMON_LANG_CODES = ['en-US', 'en-GB', 'es', 'fr', 'de', 'it', 'pt-BR', 'ru', 'ja', 'ko', 'zh-CN', 'ar', 'hi', 'nl', 'sv', 'pl'];

export function LanguageSettings({ searchQuery }: { searchQuery: string }) {
  const { settings, set } = useSettingsStore();
  const [searchLang, setSearchLang] = useState('');
  const [available, setAvailable] = useState<string[]>([]);

  useEffect(() => {
    window.bridge.spellcheckGetLanguages().then(setAvailable);
  }, []);

  const currentLangs = settings.spellcheckLanguages || ['en-US'];

  const toggleLanguage = async (code: string) => {
    let newLangs: string[];
    if (currentLangs.includes(code)) {
      newLangs = currentLangs.filter(l => l !== code);
      if (newLangs.length === 0) newLangs = ['en-US'];
    } else {
      newLangs = [...currentLangs, code];
    }
    await set('spellcheckLanguages', newLangs);
    await window.bridge.spellcheckSetLanguages(newLangs);
    setAvailable(newLangs);
  };

  const setSingleLanguage = async (code: string) => {
    const newLangs = [code];
    await set('spellcheckLanguages', newLangs);
    await window.bridge.spellcheckSetLanguages(newLangs);
    setAvailable(newLangs);
  };

  const filtered = SPELLCHECK_LANGUAGES.filter(l =>
    !searchLang || l.name.toLowerCase().includes(searchLang.toLowerCase()) || l.code.toLowerCase().includes(searchLang.toLowerCase())
  );

  const commonLangs = SPELLCHECK_LANGUAGES.filter(l => COMMON_LANG_CODES.includes(l.code));

  return (
    <div className="space-y-6">
      {/* UI Language Dropdown */}
      <div className="p-5 rounded-2xl bg-surface-elevated border border-border-subtle/50 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">Browser UI language</h3>
          <p className="text-xs text-text-secondary mt-0.5">Select the language used to display the browser user interface.</p>
        </div>
        <div className="w-64">
          <Select
            value={settings.uiLanguage || 'en-US'}
            onChange={(v) => set('uiLanguage', v)}
            options={SPELLCHECK_LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
            width="100%"
          />
        </div>
      </div>

      {/* Offer to Translate Toggle */}
      <div className="p-5 rounded-2xl bg-surface-elevated border border-border-subtle/50">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Offer to translate pages</h3>
            <p className="text-xs text-text-secondary mt-0.5">Offer to translate pages that aren't in a language you read.</p>
          </div>
          <Toggle
            checked={settings.offerToTranslate}
            onChange={(v) => set('offerToTranslate', v)}
            label="Offer to translate"
          />
        </div>
      </div>

      {/* Enable Spellcheck Toggle */}
      <div className="p-5 rounded-2xl bg-surface-elevated border border-border-subtle/50">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Enable spellcheck</h3>
            <p className="text-xs text-text-secondary mt-0.5">Check spelling in text fields.</p>
          </div>
          <Toggle
            checked={settings.spellcheckEnabled}
            onChange={(v) => set('spellcheckEnabled', v)}
            label="Toggle spellcheck"
          />
        </div>
      </div>

      {/* Spell Check Languages */}
      <div className="p-5 rounded-2xl bg-surface-elevated border border-border-subtle/50">
        <h3 className="text-sm font-semibold text-text-primary mb-3">Spell check languages</h3>
        <p className="text-xs text-text-secondary mb-4">
          Select languages to use for spellchecking. {currentLangs.length > 1 ? `${currentLangs.length} languages selected.` : 'One language selected.'}
        </p>

        {currentLangs.length > 1 && (
          <div className="mb-4">
            <button
              onClick={() => setSingleLanguage('en-US')}
              className="text-[11px] text-accent-500 hover:underline"
            >
              Reset to single language (English US)
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-4">
          {currentLangs.map(code => {
            const lang = SPELLCHECK_LANGUAGES.find(l => l.code === code);
            return (
              <span
                key={code}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent-500/10 text-accent-600 dark:text-accent-400 text-[11px] font-medium"
              >
                {lang?.name || code}
                <button
                  onClick={() => toggleLanguage(code)}
                  className="ml-0.5 hover:text-accent-700 dark:hover:text-accent-300 transition-colors"
                >
                  &times;
                </button>
              </span>
            );
          })}
        </div>

        <div className="relative mb-4">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchLang}
            onChange={e => setSearchLang(e.target.value)}
            placeholder="Search languages..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] border border-border-subtle/40 text-[12px] text-text-primary placeholder:text-text-muted/50 outline-none focus:border-accent-500/30"
          />
        </div>

        {!searchLang && (
          <div className="mb-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-2">Common languages</div>
            <div className="flex flex-wrap gap-1.5">
              {commonLangs.map(l => (
                <button
                  key={l.code}
                  onClick={() => toggleLanguage(l.code)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-medium border transition",
                    currentLangs.includes(l.code)
                      ? "bg-accent-500/10 border-accent-500/20 text-accent-600 dark:text-accent-400"
                      : "bg-black/[0.03] dark:bg-white/[0.03] border-border-subtle/30 text-text-secondary hover:border-border-subtle"
                  )}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="max-h-48 overflow-y-auto space-y-0.5">
          {filtered.map(l => (
            <button
              key={l.code}
              onClick={() => toggleLanguage(l.code)}
              className={cn(
                "w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[12px] transition-colors",
                currentLangs.includes(l.code)
                  ? "bg-accent-500/8 text-accent-600 dark:text-accent-400 font-medium"
                  : "text-text-secondary hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
              )}
            >
              <span>{l.name}</span>
              <span className="text-[10px] font-mono text-text-muted">{l.code}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
