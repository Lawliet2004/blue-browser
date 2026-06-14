import { useState, useEffect, useCallback } from 'react';
import { Languages, X, Check, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface TranslationOverlayProps {
  open: boolean;
  onClose: () => void;
  tabId?: string;
}

export function TranslationOverlay({ open, onClose, tabId }: TranslationOverlayProps) {
  const [languages, setLanguages] = useState<Array<{ code: string; name: string }>>([]);
  const [targetLang, setTargetLang] = useState('en');
  const [translating, setTranslating] = useState(false);
  const [showLangPicker, setShowLangPicker] = useState(false);

  useEffect(() => {
    if (!open) return;
    window.bridge.translateGetLanguages().then(setLanguages).catch((err) => console.warn('Failed to get languages:', err));
  }, [open]);

  const handleTranslate = useCallback(async () => {
    if (!tabId) return;
    setTranslating(true);
    try {
      await window.bridge.translatePage({
        tabId,
        targetLang
      });
      onClose();
    } catch (err) {
      console.warn('Translate failed:', err);
    } finally {
      setTranslating(false);
    }
  }, [tabId, targetLang, onClose]);

  const currentLang = languages.find((l) => l.code === targetLang);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="flex items-center gap-2 px-4 py-2 border-b text-sm"
          style={{
            background: 'rgb(var(--surface-overlay))',
            borderColor: 'rgb(var(--border-color))',
          }}
        >
          <Languages size={16} className="text-text-secondary shrink-0" />
          <span className="text-text-secondary">Translate this page?</span>

          <div className="relative">
            <button
              onClick={() => setShowLangPicker((o) => !o)}
              className="flex items-center gap-1 px-2 py-1 rounded text-sm hover:bg-hover-bg transition-colors"
            >
              {currentLang?.name || 'English'}
              <ChevronDown size={14} />
            </button>
            {showLangPicker && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowLangPicker(false)} />
                <div
                  className="absolute top-full left-0 mt-1 z-20 max-h-60 overflow-y-auto rounded-lg shadow-lg border min-w-[160px]"
                  style={{
                    background: 'rgb(var(--surface-card))',
                    borderColor: 'rgb(var(--border-color))',
                  }}
                >
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => {
                        setTargetLang(lang.code);
                        setShowLangPicker(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-sm hover:bg-hover-bg transition-colors flex items-center justify-between ${
                        targetLang === lang.code ? 'text-primary' : 'text-text-secondary'
                      }`}
                    >
                      {lang.name}
                      {targetLang === lang.code && <Check size={14} />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button
            onClick={handleTranslate}
            disabled={translating}
            className="px-3 py-1 rounded text-sm bg-primary text-white hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {translating ? 'Translating...' : 'Translate'}
          </button>

          <button
            onClick={onClose}
            className="ml-auto p-1 rounded hover:bg-hover-bg transition-colors text-text-secondary"
          >
            <X size={16} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
