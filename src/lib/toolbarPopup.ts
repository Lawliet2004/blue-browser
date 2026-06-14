/**
 * Helpers for spawning a toolbar popup as a transparent child window.
 *
 * Why this exists: in Electron, BrowserView (web content) is layered above
 * the renderer's HTML, so a dropdown rendered in the main React tree always
 * gets covered by the page. Instead of shrinking the BrowserView every time
 * a popup opens (the previous workaround, which made the page jump), we
 * spawn a small transparent window for each popup. This module gives the
 * trigger buttons a tidy API that hides the IPC + getBoundingClientRect
 * boilerplate.
 */

import { useEffect, useState, type RefObject } from 'react';
import type { ToolbarPopupName } from '@shared/ipc-types';

interface OpenPopupArgs {
  /** Logical popup name — must match a route in App.tsx. */
  name: ToolbarPopupName;
  /** Trigger button — the popup is anchored to its bottom-right corner. */
  triggerRef: RefObject<HTMLElement | null>;
  /** Popup content size in CSS pixels (used to size the BrowserWindow). */
  width: number;
  height: number;
  /** Optional extras forwarded to the popup as URL query params. */
  extras?: Record<string, string>;
}

// ---------------------------------------------------------------------------
// In-process pub/sub — lets toggleToolbarPopup immediately signal to all
// useToolbarPopupOpenState hooks that a popup just opened. Without this the
// "open" state in every trigger button was always false because there was no
// mechanism to set it to true — only the close-event from main flipped it.
// ---------------------------------------------------------------------------
type OpenListener = (openedName: ToolbarPopupName) => void;
const _openListeners = new Set<OpenListener>();

function _emitOpened(name: ToolbarPopupName) {
  _openListeners.forEach((fn) => fn(name));
}

function _subscribeOpened(fn: OpenListener): () => void {
  _openListeners.add(fn);
  return () => _openListeners.delete(fn);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Open or close a toolbar popup. Calling with the same name as the currently
 * open popup closes it; with a different name swaps to the new one.
 *
 * After firing the IPC, immediately emits an in-process "opened" signal so
 * trigger buttons can flip their active style without waiting for a round-trip.
 */
export function toggleToolbarPopup(args: OpenPopupArgs): void {
  const el = args.triggerRef.current;
  if (!el) return;
  const r = el.getBoundingClientRect();
  window.bridge.toggleToolbarPopup({
    name: args.name,
    anchor: { top: r.top, right: r.right, bottom: r.bottom, left: r.left },
    width: args.width,
    height: args.height,
    extras: args.extras,
  });
  // Signal to all hook instances that this popup is now open.
  // (If it was already open, popup-window-manager closes it and we'll receive
  // an onToolbarPopupClosed IPC event, which will set open=false.)
  _emitOpened(args.name);
}

/**
 * React hook that tracks whether the named toolbar popup is currently open.
 *
 * open:
 *  - Flips true  when toggleToolbarPopup() is called with this name
 *    (immediate, via the in-process bus — no IPC round-trip needed).
 *  - Flips false when the popup window closes for any reason (blur, Esc,
 *    parent move) — see PopupWindowManager which sends ToolbarPopupClosed.
 *
 * lastClosedAt:
 *  - Debounces the re-open that would otherwise happen because the popup
 *    blurs (firing the closed event) a few ms BEFORE the click handler runs
 *    when the user clicks the trigger a second time. Without this guard the
 *    popup would immediately re-open every time the button is clicked to close.
 */
export function useToolbarPopupOpenState(name: ToolbarPopupName): {
  open: boolean;
  lastClosedAt: number;
  markClosed: () => void;
} {
  const [open, setOpen] = useState(false);
  const [lastClosedAt, setLastClosedAt] = useState(0);

  // Listen for the in-process "opened" signal fired by toggleToolbarPopup.
  useEffect(() => {
    return _subscribeOpened((openedName) => {
      if (openedName === name) {
        // This popup just opened.
        setOpen(true);
      } else {
        // A different popup just opened — this one was implicitly closed.
        setOpen(false);
      }
    });
  }, [name]);

  // Listen for the "popup closed" IPC event from the main process.
  useEffect(() => {
    return window.bridge.onToolbarPopupClosed((closedName) => {
      if (closedName === name) {
        setOpen(false);
        setLastClosedAt(Date.now());
      }
    });
  }, [name]);

  return {
    open,
    lastClosedAt,
    markClosed: () => {
      setOpen(false);
      setLastClosedAt(Date.now());
    },
  };
}

/**
 * Tiny helper for trigger buttons: wraps toggleToolbarPopup() with the
 * "click while popup is closing means close" debounce so the popup doesn't
 * immediately re-open after blur-close.
 *
 * Usage: call this inside your component body (it is NOT a hook itself).
 *   const onClick = makeToolbarPopupHandler({ name, triggerRef, width, height, lastClosedAt });
 */
export function makeToolbarPopupHandler(
  args: OpenPopupArgs & { lastClosedAt: number },
): () => void {
  // Capture lastClosedAt at call time. Components that use this should
  // call it from the render body so args.lastClosedAt stays fresh.
  const { lastClosedAt, ...openArgs } = args;
  return () => {
    // If the popup just closed (within 200ms), don't immediately re-open.
    // The click that closed it via blur shouldn't also be an "open me" click.
    if (Date.now() - lastClosedAt < 200) return;
    toggleToolbarPopup(openArgs);
  };
}
