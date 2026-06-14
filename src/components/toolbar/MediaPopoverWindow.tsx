/**
 * Standalone media popover — runs inside its own transparent BrowserWindow
 * spawned by popup-window-manager. The window's WebContents subscribes to
 * the same `IPC.MediaState` broadcast that the main shell uses, so the UI
 * here is fully driven by `useMediaStore` (which the bv-media polling
 * pipeline keeps populated).
 *
 * The popup is deliberately a self-contained tree: it doesn't import the
 * main shell, browserStore, etc. Everything it needs flows in via IPC.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ListMusic,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Disc3,
  PictureInPicture2,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { useMediaStore } from '@/stores/mediaStore';
import { Tooltip } from '@/components/shared/Tooltip';
import { cn } from '@/lib/cn';

function fmtTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function MediaPopoverWindow() {
  // Subscribe the popup's own renderer to live media state from main.
  // This is a separate BrowserWindow so it has its own zustand instance,
  // and the bridge.onMediaStateChanged pipeline keeps it in sync.
  const update = useMediaStore((s) => s.update);
  const clear = useMediaStore((s) => s.clear);
  useEffect(() => {
    let mounted = true;
    window.bridge.getCurrentMediaState().then((state) => {
      if (!mounted) return;
      if (state) update(state);
      else clear();
    }).catch((err) => console.warn('Failed to get media state:', err));

    const off = window.bridge.onMediaStateChanged((e) => {
      const useful = e.playing || !!e.metadata?.title || !!e.metadata?.artworkUrl || !!e.position;
      if (useful) update(e);
      else clear();
    });
    return () => {
      mounted = false;
      off();
    };
  }, [update, clear]);

  // Esc closes the popup window. We trigger close via blur — telling the
  // main process to drop the popup is simplest by just closing window via
  // a no-op toolbar-popup-toggle of the same name. But since the window
  // itself is its own BrowserWindow, calling window.close() is enough.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const current = useMediaStore((s) => s.current);
  const optimisticPlaying = useMediaStore((s) => s.optimisticPlaying);
  const requestAction = useMediaStore((s) => s.requestAction);

  const [seekPos, setSeekPos] = useState<number | null>(null);
  const [seeking, setSeeking] = useState(false);
  const [muted, setMuted] = useState(false);
  const sliderRef = useRef<HTMLDivElement>(null);

  const metadata = current?.metadata;
  const position = current?.position;
  const playing = optimisticPlaying ?? current?.playing ?? false;
  const inPiP = current?.pictureInPicture ?? false;
  const hasMedia = !!(
    current && (metadata?.title || playing || (position && position.duration > 0))
  );

  const seekable = !!(position && position.duration > 0 && isFinite(position.duration));
  const displayTime = seeking && seekPos != null ? seekPos : position?.currentTime ?? 0;
  const progressPct = seekable
    ? Math.min(100, Math.max(0, (displayTime / position!.duration) * 100))
    : 0;

  // ------------------------------------------------------------------
  // Pointer-driven scrubbing
  // ------------------------------------------------------------------
  const computeSeekTimeFromEvent = (clientX: number): number | null => {
    if (!sliderRef.current || !position || !position.duration) return null;
    const rect = sliderRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return pct * position.duration;
  };
  const onSliderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!seekable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setSeeking(true);
    const t = computeSeekTimeFromEvent(e.clientX);
    if (t != null) setSeekPos(t);
  };
  const onSliderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!seeking) return;
    const t = computeSeekTimeFromEvent(e.clientX);
    if (t != null) setSeekPos(t);
  };
  const onSliderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!seeking) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (seekPos != null) requestAction('seekto', seekPos);
    setSeeking(false);
    setSeekPos(null);
  };

  const artworkSrc = metadata?.artworkUrl || current?.favicon || '';
  const sourceLabel =
    current?.origin?.replace(/^www\./, '') || current?.tabTitle || 'Unknown source';

  return (
    <motion.div
      initial={{ opacity: 0, y: -4, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
      style={{
        backgroundColor: 'rgb(var(--surface-elevated))',
      }}
      className={cn(
        'w-full h-full',
        'rounded-2xl border border-border-subtle',
        'shadow-soft-xl ring-1 ring-black/5 dark:ring-white/10',
        'backdrop-blur-xl backdrop-saturate-150',
        'bg-surface-elevated/95',
        'overflow-hidden',
      )}
      role="dialog"
      aria-label="Media controls"
    >
      {!hasMedia ? (
        <EmptyState />
      ) : (
        <>
          {/* TOP: artwork + meta + PiP */}
          <div className="px-4 pt-4 pb-3 flex items-start gap-3">
            <Artwork src={artworkSrc} title={metadata?.title} />

            <div className="flex-1 min-w-0 self-stretch flex flex-col">
              <div className="flex items-center gap-1.5 min-w-0">
                {current?.favicon ? (
                  <img
                    src={current.favicon}
                    alt=""
                    className="w-3.5 h-3.5 rounded-sm flex-none"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.visibility = 'hidden';
                    }}
                  />
                ) : (
                  <div className="w-3.5 h-3.5 rounded-sm bg-surface-hover flex-none" />
                )}
                <span className="text-2xs text-text-secondary truncate">{sourceLabel}</span>
              </div>

              <p className="mt-1.5 text-sm font-semibold text-text-primary leading-snug line-clamp-2">
                {metadata?.title || current?.tabTitle || 'Unknown'}
              </p>

              {(metadata?.artist || metadata?.album) && (
                <p className="mt-0.5 text-xs text-text-secondary truncate">
                  {[metadata?.artist, metadata?.album].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>

            <Tooltip
              content={inPiP ? 'Exit picture-in-picture' : 'Picture-in-picture'}
              side="bottom"
            >
              <button
                onClick={() => requestAction('pip')}
                aria-label="Picture in picture"
                aria-pressed={inPiP}
                className={cn(
                  'h-8 w-8 inline-flex items-center justify-center rounded-full',
                  'text-text-secondary hover:bg-surface-hover hover:text-text-primary',
                  'transition-colors flex-none',
                  inPiP && 'bg-surface-active text-accent-500',
                )}
              >
                <PictureInPicture2 size={16} />
              </button>
            </Tooltip>
          </div>

          {/* SCRUBBER + PLAY */}
          <div className="px-4 pb-2 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              {seekable ? (
                <>
                  <div
                    ref={sliderRef}
                    onPointerDown={onSliderPointerDown}
                    onPointerMove={onSliderPointerMove}
                    onPointerUp={onSliderPointerUp}
                    onPointerCancel={onSliderPointerUp}
                    className="group relative h-5 flex items-center cursor-pointer touch-none"
                    role="slider"
                    aria-label="Seek"
                    aria-valuemin={0}
                    aria-valuemax={position!.duration}
                    aria-valuenow={displayTime}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (!position) return;
                      if (e.key === 'ArrowLeft') {
                        requestAction('seekto', Math.max(0, position.currentTime - 5));
                      }
                      if (e.key === 'ArrowRight') {
                        requestAction(
                          'seekto',
                          Math.min(position.duration, position.currentTime + 5),
                        );
                      }
                    }}
                  >
                    {/* Track — thicker (h-1.5) and uses a higher-contrast color
                        so it's clearly visible against the popup's dark surface. */}
                    <div className="relative w-full h-1.5 rounded-full bg-black/15 dark:bg-white/15 overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-accent-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    {/* Thumb — always visible (not hover-only) so the user
                        can see exactly where the playhead is. */}
                    <div
                      className={cn(
                        'absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full',
                        'bg-accent-500 shadow-soft-sm ring-2 ring-surface-elevated',
                        'transition-transform duration-150 w-3 h-3',
                        seeking ? 'scale-[1.167]' : 'group-hover:scale-[1.167]',
                      )}
                      style={{ left: `${progressPct}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-2xs tabular-nums text-text-muted">
                      {fmtTime(displayTime)}
                    </span>
                    <span className="text-2xs tabular-nums text-text-muted">
                      {fmtTime(position!.duration)}
                    </span>
                  </div>
                </>
              ) : (
                <LiveIndicator playing={playing} />
              )}
            </div>

            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={() => requestAction(playing ? 'pause' : 'play')}
              aria-label={playing ? 'Pause' : 'Play'}
              className={cn(
                'flex-none h-12 w-12 rounded-full inline-flex items-center justify-center',
                'bg-surface-hover hover:bg-surface-active text-text-primary',
                'transition-colors shadow-soft-md',
              )}
            >
              {playing ? (
                <Pause size={20} fill="currentColor" strokeWidth={0} />
              ) : (
                <Play
                  size={20}
                  fill="currentColor"
                  strokeWidth={0}
                  className="translate-x-[1px]"
                />
              )}
            </motion.button>
          </div>

          {/* TRANSPORT */}
          <div className="px-4 pb-3 pt-1 flex items-center justify-between">
            <div className="flex items-center gap-1">
              <Tooltip content="Previous track" side="bottom">
                <TransportButton
                  onClick={() => requestAction('previoustrack')}
                  aria-label="Previous track"
                >
                  <SkipBack size={16} fill="currentColor" strokeWidth={0} />
                </TransportButton>
              </Tooltip>
              <Tooltip content="Back 10 seconds" side="bottom">
                <TransportButton
                  onClick={() => requestAction('seekbackward')}
                  aria-label="Back 10 seconds"
                  className="relative"
                >
                  <RotateCcw size={16} />
                  <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold mt-[1px]">
                    10
                  </span>
                </TransportButton>
              </Tooltip>
              <Tooltip content="Forward 10 seconds" side="bottom">
                <TransportButton
                  onClick={() => requestAction('seekforward')}
                  aria-label="Forward 10 seconds"
                  className="relative"
                >
                  <RotateCw size={16} />
                  <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold mt-[1px]">
                    10
                  </span>
                </TransportButton>
              </Tooltip>
              <Tooltip content="Next track" side="bottom">
                <TransportButton
                  onClick={() => requestAction('nexttrack')}
                  aria-label="Next track"
                >
                  <SkipForward size={16} fill="currentColor" strokeWidth={0} />
                </TransportButton>
              </Tooltip>
            </div>

            <Tooltip content={muted ? 'Unmute tab' : 'Mute tab'} side="bottom">
              <TransportButton
                onClick={() => {
                  if (current) {
                    const next = !muted;
                    setMuted(next);
                    window.bridge.setTabMuted(current.tabId, next);
                  }
                }}
                aria-label={muted ? 'Unmute tab' : 'Mute tab'}
                className={cn(muted && 'text-accent-500')}
              >
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </TransportButton>
            </Tooltip>
          </div>
        </>
      )}
    </motion.div>
  );
}

function Artwork({ src, title }: { src: string; title?: string }) {
  const [errored, setErrored] = useState(false);
  return (
    <div
      className={cn(
        'flex-none w-16 h-16 rounded-lg overflow-hidden',
        'bg-surface-hover flex items-center justify-center',
        'shadow-soft-sm ring-1 ring-black/5 dark:ring-white/10',
      )}
      aria-label={title ? `Artwork for ${title}` : 'Media artwork'}
    >
      {src && !errored ? (
        <img
          src={src}
          alt=""
          className="w-full h-full object-cover"
          onError={() => setErrored(true)}
        />
      ) : (
        <Disc3 size={26} className="text-text-muted" />
      )}
    </div>
  );
}

function LiveIndicator({ playing }: { playing: boolean }) {
  return (
    <div className="h-5 flex items-center gap-1">
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.span
          key={i}
          className="w-1 rounded-full bg-accent-500"
          animate={playing ? { height: [4, 12, 6, 14, 4] } : { height: 4 }}
          transition={
            playing
              ? { duration: 0.9, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }
              : { duration: 0.2 }
          }
        />
      ))}
      <span className="ml-2 text-2xs uppercase tracking-wider text-text-muted">
        {playing ? 'Live' : 'Paused'}
      </span>
    </div>
  );
}

function TransportButton({
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'h-8 w-8 inline-flex items-center justify-center rounded-full',
        'text-text-secondary hover:bg-surface-hover hover:text-text-primary',
        'active:bg-surface-active transition-colors',
        'disabled:opacity-40 disabled:pointer-events-none',
        className,
      )}
    >
      {children}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-8 text-center h-full">
      <div className="w-12 h-12 rounded-full bg-surface-hover flex items-center justify-center mb-3">
        <ListMusic size={22} className="text-text-muted" />
      </div>
      <p className="text-sm font-medium text-text-primary">No media playing</p>
      <p className="text-2xs text-text-muted mt-1 max-w-[260px]">
        Controls appear here when you play music or video in any tab.
      </p>
    </div>
  );
}
