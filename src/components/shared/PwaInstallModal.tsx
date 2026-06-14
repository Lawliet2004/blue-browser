import { useEffect, useState } from 'react';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Globe } from 'lucide-react';

interface PwaInstallModalProps {
  open: boolean;
  onClose: () => void;
  tabUrl: string;
  tabTitle: string;
  tabFavicon: string | null;
}

export function PwaInstallModal({ open, onClose, tabUrl, tabTitle, tabFavicon }: PwaInstallModalProps) {
  const [title, setTitle] = useState(tabTitle || 'Web App');
  const [domain, setDomain] = useState('');

  useEffect(() => {
    if (open) {
      setTitle(tabTitle || 'Web App');
      try {
        setDomain(new URL(tabUrl).hostname);
      } catch {
        setDomain(tabUrl);
      }
    }
  }, [open, tabTitle, tabUrl]);

  const handleInstall = async () => {
    await window.bridge.installPWA({
      url: tabUrl,
      title: title.trim() || tabTitle || 'Web App',
      favicon: tabFavicon,
    });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Install app?" width="sm">
      <div className="px-6 py-5 space-y-5">
        <p className="text-sm text-text-secondary leading-relaxed">
          Install this site as a standalone application. It will launch in a dedicated window, free of typical browser controls, offering a fast and focused native experience.
        </p>

        <div className="flex items-center gap-4 p-4 rounded-xl border border-border-subtle bg-black/[0.02] dark:bg-white/[0.02]">
          <div className="flex-shrink-0 flex items-center justify-center w-12 h-12 rounded-xl bg-black/[0.04] dark:bg-white/[0.04]">
            {tabFavicon ? (
              <img
                src={tabFavicon}
                alt={title}
                className="w-7 h-7 object-contain"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            ) : (
              <Globe className="w-6 h-6 text-text-secondary" />
            )}
          </div>
          <div className="flex-grow min-w-0">
            <label className="block text-3xs font-medium text-text-secondary mb-1 uppercase tracking-wider">
              App Name
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              className="w-full h-8 px-2 rounded-md border border-border-subtle bg-surface-overlay
                text-sm text-text-primary outline-none transition-colors
                focus:border-accent-500 focus:ring-1 focus:ring-accent-500/20"
            />
            <span className="block text-2xs text-text-secondary mt-1 truncate">
              {domain}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 px-6 py-4 bg-black/[0.015] dark:bg-white/[0.015]">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" onClick={handleInstall}>
          Install
        </Button>
      </div>
    </Modal>
  );
}
