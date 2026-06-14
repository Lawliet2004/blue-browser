import { useEffect, useState } from 'react';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Select } from '@/components/shared/Select';
import { useBookmarkStore } from '@/stores/bookmarkStore';

interface BookmarkModalProps {
  open: boolean;
  onClose: () => void;
  tabUrl: string;
  tabTitle: string;
  tabFavicon: string | null;
}

export function BookmarkModal({ open, onClose, tabUrl, tabTitle, tabFavicon }: BookmarkModalProps) {
  const bookmarks = useBookmarkStore((s) => s.bookmarks);
  const existing = bookmarks.find((b) => b.url === tabUrl);
  const [title, setTitle] = useState(tabTitle || tabUrl);
  const [folder, setFolder] = useState<string>(existing?.folder || 'Bookmarks bar');

  useEffect(() => {
    if (open) {
      setTitle(existing?.title || tabTitle || tabUrl);
      setFolder(existing?.folder || 'Bookmarks bar');
    }
  }, [open, existing, tabTitle, tabUrl]);

  const folders = Array.from(
    new Set(['Bookmarks bar', 'Other bookmarks', ...bookmarks.map((b) => b.folder)]),
  );

  const handleDone = async () => {
    if (existing) {
      await useBookmarkStore.getState().update({ ...existing, title, folder });
    } else {
      await useBookmarkStore.getState().add({
        url: tabUrl,
        title,
        favicon: tabFavicon,
        folder,
        createdAt: Date.now(),
        position: 0,
      });
    }
    onClose();
  };

  const handleRemove = async () => {
    await useBookmarkStore.getState().remove(tabUrl);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={existing ? 'Edit bookmark' : 'Bookmark added'} width="sm">
      <div className="px-6 py-5 space-y-4">
        <div>
          <label className="block text-2xs font-medium text-text-secondary mb-1.5 uppercase tracking-wider">
            Name
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            className="w-full h-9 px-3 rounded-lg border border-border-subtle bg-surface-overlay
              text-sm text-text-primary outline-none transition-colors
              focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
          />
        </div>
        <div>
          <label className="block text-2xs font-medium text-text-secondary mb-1.5 uppercase tracking-wider">
            Folder
          </label>
          <Select
            value={folder}
            onChange={setFolder}
            options={folders.map((f) => ({ value: f, label: f }))}
            width="100%"
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-6 py-4 bg-black/[0.015] dark:bg-white/[0.015]">
        <Button variant="ghost" onClick={handleRemove}>
          Remove
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleDone}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
}
