# Browser Codebase Audit & Hardening Report

This is a living document tracking the findings and fixes across the 10-phase hardening plan.

## Phase 1: Architecture Mapping

### Process Boundaries & IPC
- **Main Process (`electron/main.ts`)**: Initializes the app, handles multi-window lifecycle, initializes SQLite database per profile, and bootstraps core services (Adblock, Sync, PWA, Terminal).
- **Renderer Process (`src/App.tsx`)**: A single React SPA that renders the browser shell (tab strip, omnibox, settings overlays). It communicates via `window.bridge`.
- **Preload Scripts (`electron/preload.ts`, `electron/bv-preload.ts`)**: 
  - `preload.ts` exposes the `window.bridge` to the main browser UI. It uses `ipcRenderer.invoke` for commands and `ipcRenderer.on` for events.
  - `bv-preload.ts` runs inside every web tab. It injects context menus, handles fingerprint spoofing, password autofill, and translates renderer-specific messages.
- **Source of Truth**: The Main process holds the definitive state for open tabs, window bounds, database records, and active services. The Renderer mirrors state (e.g., `useBrowserStore`) but relies on IPC events (`TabUpdated`, `NavState`) to stay in sync.

### Tab Lifecycle & Window Management
- **Manager**: `BrowserViewManager` (`electron/browser-view-manager.ts`).
- **Mechanism**: Every tab is a native Electron `BrowserView` attached to the main `BrowserWindow`. 
- **Efficiency**: Only the active tab is attached to the window; inactive tabs are removed from the view hierarchy (`win.removeBrowserView`) to prevent hardware acceleration ghosting. Tabs can be put to "sleep" (renderer process destroyed) to save memory.

### State Management & Persistence
- **Storage Backend**: SQLite via `better-sqlite3` (`electron/db/database.ts`).
- **Profile Isolation**: All SQL queries require a `profileId`. Databases are physically stored in `<userData>/profiles/<profileId>/data.sqlite`.

### Ad-blocking Engine
- **Engine**: `electron/adblock/adblock-engine.ts`.
- **Mechanism**: Parses EasyList syntax, maintains an in-memory Trie/Set structure for fast URL matching. It intercepts requests via `session.defaultSession.webRequest.onBeforeRequest` in `session-policy.ts`.

---

## Phase 2: Feature Inventory Matrix

| Feature | Status | Root Cause / Notes |
|---------|--------|---------------------|
| **Tabs & Groups** | Working | Implemented via `BrowserViewManager` and `browserStore`. UUID fixes applied in Phase 1. |
| **Bookmarks/History** | Working | Fully backed by SQLite and rendered in dedicated React UI pages. |
| **Passwords/Passkeys**| Working | SQLite persistence, OS-level encryption for API keys/passwords. |
| **Reader Mode** | Working | Uses `@mozilla/readability` inside `ReaderPage.tsx`. Bypasses CORS via main-process `fetchHtml`. |
| **Ad-blocker** | Working | Built-in rules work. Cosmetic filtering (CSS injection) works (silent fail fixed in Phase 1). |
| **Sync Engine** | **BROKEN** | *CRITICAL FLAW:* `DeltaSyncEngine` uses Google Drive via `pushToDrive` which blindly overwrites `chrome-clone-sync-v1.json`. This causes permanent data loss if multiple devices sync concurrently. |
| **PWA Installation** | Partial (DB Only) | Saves to SQLite and can launch isolated windows, but OS-level shortcuts (Windows `.lnk`, Linux `.desktop`) are explicitly stubbed with `console.log`. |
| **Web3 / Tor / IPFS** | UI Only / Stubbed | UI disabled in Phase 1. Backend implementations do not exist. |
| **Extensions** | Partial | Uses Electron's native `loadExtension`. Many MV3 APIs are unsupported (e.g., `declarativeNetRequest`, `sidePanel`). Fails gracefully but isn't 100% Chrome compatible. |
| **Media Casting** | Working | Custom DIAL/Cast implementation on port 8009 using raw sockets. |
