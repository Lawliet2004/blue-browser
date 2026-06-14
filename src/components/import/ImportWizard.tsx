import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Chrome, Bookmark, Clock, Key, CheckCircle, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/shared/Button';

type ImportType = 'bookmarks' | 'history' | 'passwords';
type Step = 'detect' | 'select' | 'importing' | 'done';

interface ImportResult {
  bookmarks: number;
  history: number;
  passwords: number;
  errors: string[];
}

export function ImportWizard() {
  const [step, setStep] = useState<Step>('detect');
  const [selected, setSelected] = useState<Set<ImportType>>(new Set(['bookmarks', 'history']));
  const [result, setResult] = useState<ImportResult | null>(null);

  const toggle = (type: ImportType) => {
    const next = new Set(selected);
    if (next.has(type)) next.delete(type);
    else next.add(type);
    setSelected(next);
  };

  const startImport = async () => {
    setStep('importing');
    setResult(null);
    try {
      const r = await window.bridge.importFromChrome({
        types: Array.from(selected) as ImportType[],
      });
      setResult(r);
      setStep('done');
    } catch (err) {
      setResult({ bookmarks: 0, history: 0, passwords: 0, errors: [String(err)] });
      setStep('done');
    }
  };

  const options: { type: ImportType; label: string; icon: typeof Bookmark; description: string }[] = [
    { type: 'bookmarks', label: 'Bookmarks', icon: Bookmark, description: 'Import saved bookmarks from Chrome\'s bookmarks bar and other bookmarks.' },
    { type: 'history', label: 'Browsing history', icon: Clock, description: 'Import your browsing history including visit times and counts.' },
    { type: 'passwords', label: 'Saved passwords', icon: Key, description: 'Import saved login credentials. Encrypted passwords cannot be imported.' },
  ];

  return (
    <div className="space-y-8">
      <AnimatePresence mode="wait">
        {step === 'detect' && (
          <motion.div
            key="detect"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-center py-10"
          >
            <div className="inline-flex h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-400 via-blue-500 to-blue-700 items-center justify-center mb-6 shadow-soft-lg">
              <Chrome size={32} className="text-white" />
            </div>
            <h2 className="text-xl font-semibold text-text-primary mb-2">Import from Chrome</h2>
            <p className="text-sm text-text-secondary max-w-md mx-auto mb-8 leading-relaxed">
              Transfer your bookmarks, browsing history, and saved passwords from Google Chrome to this browser.
            </p>
            <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 mb-6">
              <CheckCircle size={14} />
              <span>Chrome installation detected</span>
            </div>
            <Button onClick={() => setStep('select')}>
              Get started <ArrowRight size={14} className="ml-1.5" />
            </Button>
          </motion.div>
        )}

        {step === 'select' && (
          <motion.div
            key="select"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="max-w-lg mx-auto"
          >
            <h2 className="text-lg font-semibold text-text-primary mb-1">Choose what to import</h2>
            <p className="text-sm text-text-secondary mb-6">Select the data types you'd like to bring over from Chrome.</p>

            <div className="space-y-3 mb-8">
              {options.map((opt) => {
                const checked = selected.has(opt.type);
                return (
                  <button
                    key={opt.type}
                    onClick={() => toggle(opt.type)}
                    className={`w-full flex items-start gap-4 p-4 rounded-2xl border text-left transition ${
                      checked
                        ? 'bg-accent-500/5 border-accent-500/30'
                        : 'bg-surface-elevated border-border-subtle/30 hover:border-border-subtle/60'
                    }`}
                  >
                    <div className={`flex items-center justify-center w-10 h-10 rounded-xl flex-none ${
                      checked ? 'bg-accent-500/10 text-accent-500' : 'bg-black/[0.04] dark:bg-white/[0.05] text-text-secondary'
                    }`}>
                      <opt.icon size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${checked ? 'text-accent-600 dark:text-accent-400' : 'text-text-primary'}`}>
                        {opt.label}
                      </p>
                      <p className="text-xs text-text-secondary mt-0.5">{opt.description}</p>
                    </div>
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-none mt-1 ${
                      checked ? 'bg-accent-500 border-accent-500' : 'border-border-subtle/40'
                    }`}>
                      {checked && <CheckCircle size={12} className="text-white" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between">
              <button
                onClick={() => setStep('detect')}
                className="text-sm text-text-muted hover:text-text-primary transition-colors"
              >
                Back
              </button>
              <Button onClick={startImport} disabled={selected.size === 0}>
                Import selected <ArrowRight size={14} className="ml-1.5" />
              </Button>
            </div>
          </motion.div>
        )}

        {step === 'importing' && (
          <motion.div
            key="importing"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-center py-16"
          >
            <Loader2 size={40} className="mx-auto mb-6 text-accent-500 animate-spin" />
            <h2 className="text-lg font-semibold text-text-primary mb-2">Importing your data...</h2>
            <p className="text-sm text-text-secondary">This may take a moment depending on the amount of data.</p>
          </motion.div>
        )}

        {step === 'done' && result && (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="max-w-lg mx-auto text-center"
          >
            <div className="inline-flex h-16 w-16 rounded-full bg-emerald-500/10 items-center justify-center mb-6">
              <CheckCircle size={32} className="text-emerald-500" />
            </div>
            <h2 className="text-xl font-semibold text-text-primary mb-4">Import complete</h2>

            <div className="space-y-3 mb-8">
              {selected.has('bookmarks') && (
                <div className="flex items-center justify-between p-4 rounded-xl bg-surface-elevated border border-border-subtle/30">
                  <div className="flex items-center gap-3">
                    <Bookmark size={16} className="text-text-secondary" />
                    <span className="text-sm text-text-primary">Bookmarks</span>
                  </div>
                  <span className="text-sm font-semibold text-text-primary">{result.bookmarks}</span>
                </div>
              )}
              {selected.has('history') && (
                <div className="flex items-center justify-between p-4 rounded-xl bg-surface-elevated border border-border-subtle/30">
                  <div className="flex items-center gap-3">
                    <Clock size={16} className="text-text-secondary" />
                    <span className="text-sm text-text-primary">History entries</span>
                  </div>
                  <span className="text-sm font-semibold text-text-primary">{result.history}</span>
                </div>
              )}
              {selected.has('passwords') && (
                <div className="flex items-center justify-between p-4 rounded-xl bg-surface-elevated border border-border-subtle/30">
                  <div className="flex items-center gap-3">
                    <Key size={16} className="text-text-secondary" />
                    <span className="text-sm text-text-primary">Passwords</span>
                  </div>
                  <span className="text-sm font-semibold text-text-primary">{result.passwords}</span>
                </div>
              )}
            </div>

            {result.errors.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 mb-6 text-left">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle size={14} className="text-amber-500" />
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Warnings</span>
                </div>
                <ul className="space-y-1">
                  {result.errors.map((err, i) => (
                    <li key={i} className="text-xs text-amber-600 dark:text-amber-400/80">{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <Button onClick={() => { setStep('detect'); setSelected(new Set(['bookmarks', 'history'])); }}>
              Done
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
