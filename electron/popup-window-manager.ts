/**
 * Toolbar popup window manager.
 *
 * Architectural note: in Electron, BrowserView (the native widget that hosts
 * web pages) renders ABOVE the BrowserWindow's renderer HTML. That means an
 * HTML dropdown rendered in the toolbar's React tree can never visually float
 * over a tab's web content — the BrowserView would always sit in front.
 *
 * The previous implementation worked around this by physically clipping the
 * BrowserView with `setOverlayState({ rightOffset })` whenever a toolbar
 * popup opened. The page would then jump/shrink whenever the user clicked
 * the menu, media controls, profile button, etc. — disorienting and very
 * un-Chrome-like.
 *
 * This manager fixes that by spawning a small transparent **child window**
 * per popup. The child sits on top of the main window (always-on-top with
 * `parent: mainWin`), is sized to the popup's content, and is positioned
 * directly under the trigger button. The BrowserView keeps its full bounds
 * and the page never shifts.
 *
 * Behavior:
 *   - Calling toggle() with the same name closes the existing popup.
 *   - Calling toggle() with a different name closes the previous popup and
 *     opens the new one.
 *   - The popup auto-closes on blur, on parent move/resize/maximize, and on
 *     the close-callback fired by the renderer (Esc handling lives there so
 *     keystrokes work even when the popup has focus).
 *   - When closed for any reason we send `IPC.ToolbarPopupClosed` to the
 *     parent renderer with the popup name so the trigger button can flip
 *     its `active` state back off.
 */

import { BrowserWindow, app, screen } from 'electron';
import path from 'node:path';
import { IPC, type ToolbarPopupName, type ToggleToolbarPopupPayload } from '../shared/ipc-types';

/** Pixel gutter between the trigger's bottom edge and the popup's top edge. */
const POPUP_GUTTER = 6;
/** Minimum margin from the window edge so the popup never gets clipped. */
const EDGE_MARGIN = 8;

interface ActivePopup {
  name: ToolbarPopupName;
  win: BrowserWindow;
  parent: BrowserWindow;
  /** Listeners we registered on parent so we can detach them on close. */
  detachParentListeners: () => void;
}

export class PopupWindowManager {
  /** One popup at a time per parent window — clicking another button swaps. */
  private byParent = new Map<string, ActivePopup>();

  /**
   * Toggle the named popup for `parent`. Returns true if a popup is now open,
   * false if the call closed the existing popup.
   */
  toggle(parent: BrowserWindow, parentId: string, payload: ToggleToolbarPopupPayload): boolean {
    const existing = this.byParent.get(parentId);
    if (existing) {
      // Same name → user clicked the same button again → close.
      const wasSame = existing.name === payload.name;
      this.close(parentId);
      if (wasSame) return false;
    }
    this.open(parent, parentId, payload);
    return true;
  }

  /** Force-close any popup attached to `parentId`. */
  close(parentId: string): void {
    const active = this.byParent.get(parentId);
    if (!active) return;
    this.byParent.delete(parentId);
    active.detachParentListeners();
    if (!active.win.isDestroyed()) {
      active.win.close();
    }
  }

  /** Force-close every tracked popup — used on app quit. */
  closeAll(): void {
    for (const id of [...this.byParent.keys()]) {
      this.close(id);
    }
  }

  /**
   * Iterate every currently-open popup window. Used by IPC broadcast paths
   * (media state, memory stats) to reach popup webContents in addition to
   * the main windows.
   */
  *allWindows(): Iterable<BrowserWindow> {
    for (const active of this.byParent.values()) {
      if (!active.win.isDestroyed()) yield active.win;
    }
  }

  // ------------------------------------------------------------------
  // private
  // ------------------------------------------------------------------

  private open(
    parent: BrowserWindow,
    parentId: string,
    payload: ToggleToolbarPopupPayload,
  ): void {
    const { name, anchor, width, height, extras } = payload;

    // Anchor coords are in window-content space. Convert to screen space
    // using parent's content bounds, then clamp into the work area so the
    // popup is fully visible even when the trigger sits near a screen edge.
    const contentBounds = parent.getContentBounds();
    let x = Math.round(contentBounds.x + anchor.right - width);
    let y = Math.round(contentBounds.y + anchor.bottom + POPUP_GUTTER);

    const display = screen.getDisplayMatching(contentBounds);
    const work = display.workArea;
    x = Math.min(Math.max(x, work.x + EDGE_MARGIN), work.x + work.width - width - EDGE_MARGIN);
    y = Math.min(Math.max(y, work.y + EDGE_MARGIN), work.y + work.height - height - EDGE_MARGIN);

    const win = new BrowserWindow({
      width,
      height,
      x,
      y,
      frame: false,
      resizable: false,
      transparent: true,
      // hasShadow: false would flatten the look; we keep the OS shadow which
      // matches Chrome's dropdowns nicely on macOS/Windows.
      alwaysOnTop: true,
      parent,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    // ---- Cascade: close popup if the parent moves/resizes/maxes/blurs.
    const closeFromParent = () => this.close(parentId);
    parent.on('move', closeFromParent);
    parent.on('resize', closeFromParent);
    parent.on('minimize', closeFromParent);
    parent.on('maximize', closeFromParent);
    parent.on('unmaximize', closeFromParent);
    const detachParentListeners = () => {
      parent.off('move', closeFromParent);
      parent.off('resize', closeFromParent);
      parent.off('minimize', closeFromParent);
      parent.off('maximize', closeFromParent);
      parent.off('unmaximize', closeFromParent);
    };

    // ---- Auto-close on blur (clicking outside the popup).
    win.on('blur', () => this.close(parentId));

    // ---- On close: notify the parent renderer so the trigger button can
    //      flip its `active` state back off.
    win.on('closed', () => {
      // Only fire if we still own this popup (closeAll on quit may have
      // already removed it).
      if (this.byParent.get(parentId)?.win === win) {
        this.byParent.delete(parentId);
        detachParentListeners();
      }
      if (!parent.isDestroyed()) {
        parent.webContents.send(IPC.ToolbarPopupClosed, name);
      }
    });

    // ---- Build the renderer URL.
    // We piggyback on the SPA bundle: a hash route #toolbar-popup/{name}
    // tells App.tsx to render only the popup component, fullscreen-inside
    // its tiny window. Anchor + extras travel as query params for the
    // popup component to read on mount.
    const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
    const queryParams = new URLSearchParams({
      windowId: parentId,
      name,
      ...(extras || {}),
    }).toString();
    const hash = `toolbar-popup/${name}`;

    if (isDev) {
      win.loadURL(`http://localhost:5173/?${queryParams}#${hash}`);
    } else {
      win.loadFile(
        path.join(__dirname, '..', '..', 'renderer', 'index.html'),
        { query: Object.fromEntries(new URLSearchParams(queryParams)), hash },
      );
    }

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) win.show();
    });

    this.byParent.set(parentId, { name, win, parent, detachParentListeners });
  }
}
