import { useEffect, useState } from 'react';
import { Monitor, X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface Source {
  id: string;
  name: string;
  thumbnailData: string;
  displayId: string;
}

interface ScreenSharePickerModalProps {
  requestId: string;
  url: string;
  onClose: () => void;
}

export function ScreenSharePickerModal({ requestId, url, onClose }: ScreenSharePickerModalProps) {
  const [sources, setSources] = useState<Source[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    // Fetch desktop sources
    window.bridge.getDesktopSources({ types: ['window', 'screen'] })
      .then(fetched => {
        setSources(fetched);
        if (fetched.length > 0) {
          setSelectedId(fetched[0].id);
        }
      })
      .catch(console.error);
  }, []);

  const handleConfirm = () => {
    window.bridge.replyScreenShare(requestId, selectedId).catch(console.error);
    onClose();
  };

  const handleCancel = () => {
    window.bridge.replyScreenShare(requestId, null).catch(console.error);
    onClose();
  };

  const origin = url.includes('://') ? new URL(url).hostname : url;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
      <div
        className="w-[600px] max-w-[90vw] bg-surface-elevated rounded-2xl shadow-soft-xl border border-surface-hover overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
      >
        <div className="px-6 py-5 border-b border-surface-hover flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-accent-50 text-accent-500 inline-flex items-center justify-center dark:bg-accent-900/40">
            <Monitor size={20} />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-text-primary leading-tight">
              Share your screen
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              <span className="font-medium text-text-secondary">{origin}</span> wants to share the contents of your screen.
            </p>
          </div>
          <button
            onClick={handleCancel}
            className="p-2 -mr-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 bg-surface-elevated max-h-[60vh] overflow-y-auto">
          <div className="grid grid-cols-3 gap-4">
            {sources.map((source) => (
              <button
                key={source.id}
                onClick={() => setSelectedId(source.id)}
                className={cn(
                  'flex flex-col items-center gap-2 p-2 rounded-xl border-2 transition-colors',
                  selectedId === source.id
                    ? 'border-accent-500 bg-accent-50/50 dark:bg-accent-900/20'
                    : 'border-transparent hover:bg-surface-hover',
                )}
              >
                <div className="w-full aspect-video bg-black/5 dark:bg-white/5 rounded-lg overflow-hidden border border-black/10 dark:border-white/10">
                  <img src={source.thumbnailData} alt={source.name} className="w-full h-full object-cover" />
                </div>
                <div className="text-xs font-medium text-text-primary truncate w-full text-center">
                  {source.name}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-surface-hover flex items-center justify-end gap-3 bg-black/[0.015] dark:bg-white/[0.015]">
          <button
            onClick={handleCancel}
            className="px-5 py-2 rounded-xl text-sm font-medium text-text-secondary hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!selectedId}
            className="px-5 py-2 rounded-xl text-sm font-medium text-white bg-accent-500 hover:bg-accent-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-soft-sm active:scale-95"
          >
            Share
          </button>
        </div>
      </div>
    </div>
  );
}
