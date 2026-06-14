import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface ShortcutModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'add' | 'edit';
  initialTitle: string;
  initialUrl: string;
  onSave: (title: string, url: string) => void;
  shortcutsCount: number;
}

export function ShortcutModal({
  isOpen,
  onClose,
  mode,
  initialTitle,
  initialUrl,
  onSave,
  shortcutsCount,
}: ShortcutModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);

  // Sync state when modal opens or initial values change
  useEffect(() => {
    if (isOpen) {
      setTitle(initialTitle);
      setUrlInput(initialUrl);
      setError(null);
    }
  }, [isOpen, initialTitle, initialUrl]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Name is required');
      return;
    }
    if (!urlInput.trim()) {
      setError('URL is required');
      return;
    }

    let url = urlInput.trim();
    if (!/^https?:\/\//i.test(url)) {
      url = 'https://' + url;
    }

    try {
      new URL(url);
    } catch (err) {
      setError('Please enter a valid URL');
      return;
    }

    if (mode === 'add' && shortcutsCount >= 9) {
      setError('Maximum of 9 shortcuts allowed');
      return;
    }

    onSave(title.trim(), url);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-background/40 backdrop-blur-md"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative w-full max-w-md rounded-3xl border border-border-subtle/80 bg-surface-elevated/90 backdrop-blur-2xl p-6 shadow-soft-2xl z-10 text-left"
          >
            <h3 className="text-lg font-semibold text-text-primary mb-4">
              {mode === 'add' ? 'Add Shortcut' : 'Edit Shortcut'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="shortcut-name" className="block text-xs font-medium text-text-secondary mb-1.5">
                  Name
                </label>
                <input
                  id="shortcut-name"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. My Website"
                  autoFocus
                  className="w-full h-10 px-3.5 rounded-xl bg-surface-base border border-border-subtle
                    text-sm outline-none text-text-primary placeholder:text-text-muted
                    focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/10 transition"
                />
              </div>

              <div>
                <label htmlFor="shortcut-url" className="block text-xs font-medium text-text-secondary mb-1.5">
                  URL
                </label>
                <input
                  id="shortcut-url"
                  type="text"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. google.com"
                  className="w-full h-10 px-3.5 rounded-xl bg-surface-base border border-border-subtle
                    text-sm outline-none text-text-primary placeholder:text-text-muted
                    focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/10 transition"
                />
              </div>

              {error && (
                <p className="text-xs text-red-500 font-medium">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-xl text-xs font-medium text-text-secondary hover:bg-surface-hover transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl text-xs font-medium bg-accent-500 hover:bg-accent-600 text-white shadow-soft-sm hover:scale-[1.02] active:scale-[0.98] transition"
                >
                  Done
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
