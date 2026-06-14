import { useEffect, useState, useMemo } from 'react';
import { Download as DownloadIcon, FolderOpen, Eye, Trash2, Pause, Play, X, Search, ArrowUp, File, Image, Music, Film, Archive, Code, CheckCircle2, AlertCircle } from 'lucide-react';
import { useDownloadsStore } from '@/stores/downloadsStore';
import { Button } from '@/components/shared/Button';
import { IconButton } from '@/components/shared/IconButton';
import { cn } from '@/lib/cn';
import type { DownloadItem } from '../../../shared/tab-types';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const day = 86400000;

  if (diff < day && d.getDate() === now.getDate()) return 'Today';
  if (diff < 2 * day) return 'Yesterday';
  if (diff < 7 * day) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function getFileIcon(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const imageExts = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'];
  const audioExts = ['mp3', 'wav', 'flac', 'ogg', 'aac', 'm4a', 'wma'];
  const videoExts = ['mp4', 'webm', 'avi', 'mkv', 'mov', 'wmv', 'flv'];
  const archiveExts = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'];
  const codeExts = ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'h', 'rs', 'go', 'rb', 'php', 'html', 'css', 'json', 'xml', 'yaml', 'toml'];

  if (imageExts.includes(ext)) return <Image size={18} />;
  if (audioExts.includes(ext)) return <Music size={18} />;
  if (videoExts.includes(ext)) return <Film size={18} />;
  if (archiveExts.includes(ext)) return <Archive size={18} />;
  if (codeExts.includes(ext)) return <Code size={18} />;
  return <File size={18} />;
}

function getFileColor(filename: string, state: string) {
  if (state !== 'completed') return state === 'cancelled' || state === 'interrupted' ? 'bg-red-500/10 text-red-600' : 'bg-accent-500/10 text-accent-500';
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const imageExts = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'];
  const audioExts = ['mp3', 'wav', 'flac', 'ogg', 'aac', 'm4a', 'wma'];
  const videoExts = ['mp4', 'webm', 'avi', 'mkv', 'mov', 'wmv', 'flv'];
  const archiveExts = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'];
  const codeExts = ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'h', 'rs', 'go', 'rb', 'php', 'html', 'css', 'json', 'xml', 'yaml', 'toml'];
  if (imageExts.includes(ext)) return 'bg-pink-500/10 text-pink-600';
  if (audioExts.includes(ext)) return 'bg-purple-500/10 text-purple-600';
  if (videoExts.includes(ext)) return 'bg-blue-500/10 text-blue-600';
  if (archiveExts.includes(ext)) return 'bg-amber-500/10 text-amber-600';
  if (codeExts.includes(ext)) return 'bg-emerald-500/10 text-emerald-600';
  return 'bg-accent-500/10 text-accent-600';
}

const INITIAL_SHOW = 25;

export function DownloadsPage() {
  const downloads = useDownloadsStore((s) => s.downloads);
  const refresh = useDownloadsStore((s) => s.refresh);
  const clear = useDownloadsStore((s) => s.clear);
  const [search, setSearch] = useState('');
  const [showCount, setShowCount] = useState(INITIAL_SHOW);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const filtered = useMemo(() => {
    if (!search.trim()) return downloads;
    const q = search.toLowerCase();
    return downloads.filter((d) =>
      d.filename.toLowerCase().includes(q) || d.url.toLowerCase().includes(q)
    );
  }, [downloads, search]);

  const grouped = useMemo(() => {
    const groups: { label: string; items: DownloadItem[] }[] = [];
    let currentLabel = '';
    let currentItems: DownloadItem[] = [];
    const sliced = filtered.slice(0, showCount);
    for (const d of sliced) {
      const label = formatDate(d.startedAt);
      if (label !== currentLabel) {
        if (currentItems.length) groups.push({ label: currentLabel, items: currentItems });
        currentLabel = label;
        currentItems = [];
      }
      currentItems.push(d);
    }
    if (currentItems.length) groups.push({ label: currentLabel, items: currentItems });
    return groups;
  }, [filtered, showCount]);

  const handleRemove = async (d: DownloadItem) => {
    if (d.state === 'in_progress' || d.state === 'paused') {
      await window.bridge.cancelDownload(d.id);
    } else {
      await window.bridge.removeDownload(d.id);
    }
    refresh();
  };

  const inProgressCount = downloads.filter((d) => d.state === 'in_progress' || d.state === 'paused').length;
  const completedCount = downloads.filter((d) => d.state === 'completed').length;

  return (
    <div className="max-w-4xl mx-auto py-8 px-8">
      <div className="flex items-center gap-3 mb-1">
        <DownloadIcon size={24} className="text-accent-500" />
        <h1 className="text-2xl font-semibold text-text-primary">Downloads</h1>
        <div className="flex items-center gap-2 ml-auto">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search downloads"
              className="h-8 w-52 rounded-lg border border-border-subtle/60 bg-surface-elevated pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent-500/50"
            />
          </div>
          {downloads.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clear}>
              <Trash2 size={14} /> Clear all
            </Button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 text-2xs text-text-muted ml-9 mb-6">
        {inProgressCount > 0 && <span>{inProgressCount} active</span>}
        {inProgressCount > 0 && completedCount > 0 && <span>·</span>}
        {completedCount > 0 && <span>{completedCount} completed</span>}
        {downloads.length > 0 && <span>·</span>}
        <span>{downloads.length} total</span>
      </div>

      {downloads.length === 0 ? (
        <div className="text-center py-24 text-text-muted">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface-elevated border border-border-subtle/40">
            <DownloadIcon size={28} className="opacity-40" />
          </div>
          <div className="text-sm font-medium text-text-secondary">No downloads yet</div>
          <p className="text-2xs mt-1.5">Files you download will appear here.</p>
          <p className="text-2xs mt-0.5">Press Ctrl+J to open this page anytime.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-24 text-text-muted">
          <Search size={32} className="mx-auto mb-3 opacity-40" />
          <div className="text-sm font-medium text-text-secondary">No results for "{search}"</div>
          <p className="text-2xs mt-1">Try a different filename or URL.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <div key={group.label}>
              <div className="flex items-center gap-2 mb-3">
                <div className="h-px flex-1 bg-border-subtle/30" />
                <span className="text-2xs font-medium text-text-muted uppercase tracking-wider">{group.label}</span>
                <div className="h-px flex-1 bg-border-subtle/30" />
              </div>
              <div className="rounded-xl border border-border-subtle/60 bg-surface-elevated divide-y divide-border-subtle/40">
                {group.items.map((d) => {
                  const pct = d.totalBytes ? Math.round((d.receivedBytes / d.totalBytes) * 100) : 0;
                  return (
                    <div key={d.id} className="group flex items-center gap-4 px-5 py-4 hover:bg-surface-hover transition-colors">
                      <div className={cn('h-11 w-11 rounded-xl flex items-center justify-center flex-none', getFileColor(d.filename, d.state))}>
                        {d.state === 'completed' ? getFileIcon(d.filename) : d.state === 'cancelled' || d.state === 'interrupted' ? <AlertCircle size={18} /> : <DownloadIcon size={18} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-text-primary truncate">{d.filename}</span>
                          {d.state === 'completed' && <CheckCircle2 size={12} className="text-emerald-500 flex-none" />}
                          {d.state === 'cancelled' && <span className="text-2xs text-red-500 font-medium flex-none">Cancelled</span>}
                          {d.state === 'interrupted' && <span className="text-2xs text-red-500 font-medium flex-none">Failed</span>}
                        </div>
                        <div className="text-2xs text-text-muted truncate max-w-[500px]">{d.url}</div>
                        {(d.state === 'in_progress' || d.state === 'paused') && (
                          <div className="mt-2 flex items-center gap-2">
                            <div className="flex-1 max-w-[300px] h-1.5 rounded-full bg-surface-active overflow-hidden">
                              <div
                                className={cn('h-full transition duration-300 origin-left rounded-full', d.state === 'paused' ? 'bg-amber-500' : 'bg-accent-500')}
                                style={{ transform: `scaleX(${pct / 100})` }}
                              />
                            </div>
                            <span className="text-2xs text-text-muted tabular-nums">
                              {formatBytes(d.receivedBytes)} / {formatBytes(d.totalBytes)} ({pct}%) {d.state === 'paused' && '(Paused)'}
                            </span>
                          </div>
                        )}
                        <div className="text-2xs text-text-muted mt-0.5">
                          {formatBytes(d.totalBytes)}
                          {d.state === 'completed' && d.completedAt && <> · Completed {new Date(d.completedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</>}
                          {d.state === 'in_progress' && <> · {new Date(d.startedAt).toLocaleString()}</>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {d.state === 'in_progress' && (
                          <IconButton size="sm" onClick={() => window.bridge.pauseDownload(d.id)} aria-label="Pause">
                            <Pause size={14} />
                          </IconButton>
                        )}
                        {d.state === 'paused' && (
                          <IconButton size="sm" onClick={() => window.bridge.resumeDownload(d.id)} aria-label="Resume">
                            <Play size={14} />
                          </IconButton>
                        )}
                        {(d.state === 'in_progress' || d.state === 'paused') && (
                          <IconButton size="sm" onClick={() => { window.bridge.cancelDownload(d.id); refresh(); }} aria-label="Cancel">
                            <X size={14} />
                          </IconButton>
                        )}
                        {d.state === 'completed' && (
                          <>
                            <IconButton size="sm" onClick={() => window.bridge.openDownload(d.id)} aria-label="Open">
                              <Eye size={14} />
                            </IconButton>
                            <IconButton size="sm" onClick={() => window.bridge.showDownloadInFolder(d.id)} aria-label="Show in folder">
                              <FolderOpen size={14} />
                            </IconButton>
                          </>
                        )}
                        {(d.state === 'completed' || d.state === 'cancelled' || d.state === 'interrupted') && (
                          <IconButton size="sm" onClick={() => handleRemove(d)} aria-label="Remove from list">
                            <Trash2 size={14} />
                          </IconButton>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {filtered.length > showCount && (
            <div className="text-center pt-2 pb-4">
              <Button variant="ghost" size="sm" onClick={() => setShowCount((c) => c + INITIAL_SHOW)}>
                <ArrowUp size={14} className="rotate-180 mr-1.5" />
                Show {Math.min(INITIAL_SHOW, filtered.length - showCount)} more ({filtered.length - showCount} remaining)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
