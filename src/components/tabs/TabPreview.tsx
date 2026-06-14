import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/cn';

// Approximate card dimensions used for viewport clamping
const CARD_WIDTH = 240;
const CARD_THUMBNAIL_HEIGHT = Math.round(CARD_WIDTH * (10 / 16)); // 150px (16:10)
const CARD_FOOTER_HEIGHT = 42;
const CARD_HEIGHT = CARD_THUMBNAIL_HEIGHT + CARD_FOOTER_HEIGHT; // ~192px

interface TabPreviewProps {
  tabId: string;
  title: string;
  visible: boolean;
  /** Bounding rect of the anchor element; if provided the card renders via a
   *  document.body portal with fixed positioning — escaping overflow:hidden. */
  anchorRect?: DOMRect | null;
  className?: string;
  position?: 'bottom' | 'right';
}

export function TabPreview({
  tabId,
  title,
  visible,
  anchorRect,
  className,
  position = 'right',
}: TabPreviewProps) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    window.bridge
      .getTabThumbnail(tabId)
      .then((thumb) => {
        if (!cancelled && thumb) setThumbnail(thumb);
      })
      .catch((err) => {
        console.error('Failed to get tab thumbnail:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, tabId]);

  // ── Compute fixed-position style when an anchor rect is supplied ──────────
  const fixedStyle: React.CSSProperties = {};
  if (anchorRect) {
    if (position === 'right') {
      fixedStyle.left = anchorRect.right + 12;
      // Vertically centre the card on the tab row; clamp to viewport edges
      const idealTop = anchorRect.top + anchorRect.height / 2 - CARD_HEIGHT / 2;
      const screenH = typeof window !== 'undefined' ? window.innerHeight : 800;
      fixedStyle.top = Math.min(
        screenH - CARD_HEIGHT - 8,
        Math.max(8, idealTop),
      );
    } else {
      // 'bottom' — centred below the anchor
      fixedStyle.top = anchorRect.bottom + 8;
      fixedStyle.left = anchorRect.left + anchorRect.width / 2 - CARD_WIDTH / 2;
    }
    fixedStyle.position = 'fixed';
    fixedStyle.zIndex = 9999;
    fixedStyle.width = CARD_WIDTH;
  }

  // ── Card markup ───────────────────────────────────────────────────────────
  const card = (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="tab-preview-card"
          initial={{ opacity: 0, x: position === 'right' ? -8 : 0, y: position === 'bottom' ? -4 : 0, scale: 0.96 }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          exit={{ opacity: 0, x: position === 'right' ? -4 : 0, scale: 0.96 }}
          transition={{ duration: 0.15, ease: [0.32, 0.72, 0, 1] }}
          className={cn(
            'pointer-events-none flex flex-col overflow-hidden rounded-xl',
            'bg-[#28282c] border border-white/[0.10]',
            'shadow-[0_12px_40px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.04)]',
            // Only apply absolute positioning when no anchor rect (legacy fallback)
            !anchorRect &&
              (position === 'bottom'
                ? 'absolute top-full mt-2 left-1/2 -translate-x-1/2 z-[1000] w-[240px]'
                : 'absolute left-full ml-3 top-0 z-[1000] w-[240px]'),
            className,
          )}
          style={anchorRect ? fixedStyle : undefined}
        >
          {/* ── Thumbnail area ── */}
          <div
            className="relative bg-black/30 flex-none"
            style={{ width: CARD_WIDTH, height: CARD_THUMBNAIL_HEIGHT }}
          >
            {thumbnail ? (
              <img
                src={thumbnail}
                alt={title}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <div
                  className="w-7 h-7 rounded-full border-2 animate-spin"
                  style={{
                    borderColor: 'rgba(255,255,255,0.08)',
                    borderTopColor: 'rgba(255,255,255,0.55)',
                  }}
                />
              </div>
            )}
            {/* Subtle inner border overlay on thumbnail */}
            <div className="absolute inset-0 rounded-t-xl shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" />
          </div>

          {/* ── Title footer ── */}
          <div
            className="px-3 flex items-center border-t border-white/[0.07] bg-[#28282c]"
            style={{ height: CARD_FOOTER_HEIGHT }}
          >
            <p className="text-[11.5px] font-semibold text-white/85 truncate leading-tight">
              {title}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // Render via portal when we have a fixed anchor rect so the card escapes
  // any overflow:hidden ancestor (e.g. the vertical sidebar aside element).
  if (anchorRect) {
    return createPortal(card, document.body);
  }
  return card;
}
