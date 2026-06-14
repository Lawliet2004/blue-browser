# Project Memory (chrome-clone)

This file acts as the project's internal knowledge base. Every significant architectural decision, bug fix pattern, and user preference is recorded here so that future iterations are faster and more reliable.

---

## ⚡ How to launch the browser (read this first)

> **Single source of truth: [`AGENTS.md`](./AGENTS.md).** If the user asks you
> to launch / run / start / open the browser, do this and nothing else:
>
> ```bash
> npm run dev
> ```
>
> This already runs Vite + waits for port 5173 + compiles Electron TS + bundles
> preload scripts + opens the window. **Do not edit `package.json`,
> `vite.config.mts`, or any tsconfig to "fix" the launch.** If it fails, follow
> the recovery recipes in `AGENTS.md` — do **not** invent new commands.

---


## 🧠 Core Architectural Principles

### 1. BrowserView Management
- **Never Resize to 0x0:** To hide a `BrowserView` on Windows, completely detach it using `mainWindow.removeBrowserView(view)`. Resizing to `0x0` causes hardware acceleration "ghosting" (portions of the old site stay visible).
- **Foreground Only:** Only the active foreground tab should be attached to the window. Background tabs must be detached to save resources and prevent rendering artifacts.

### 2. "Brave-Smooth" UI Transitions
- **Real-Time Sync:** Sidebars and overlays that animate MUST drive the native `BrowserView` bounds in real-time (60fps). Use the `onUpdate` hook in Framer Motion to call `window.bridge.setShellLeftOffset`.
- **Blur vs. Performance:** Avoid `backdrop-blur` or `glass` effects on any element that is moving or scaling. These effects are expensive and cause "micro-stutters" in Electron. Use solid, high-opacity backgrounds instead.

## 🛠️ Implementation History & Evolution

### Phase 1: Navigation & Ghosting Fix (May 2026)
- **Problem:** Websites would "stick" or ghost when switching tabs.
- **Solution:** Switched from `setBounds(0,0,0,0)` to a full `add/removeBrowserView` lifecycle in `BrowserViewManager`.
- **Result:** Crystal clear tab switching.

### Phase 2: Brave-Like Sidebar Transitions (May 2026)
- **Problem:** Sidebar felt laggy and "popped" after the animation.
- **Solution:** Implemented per-frame synchronization bridge. Native content now glides with the React UI.
- **Bezier Curve:** `[0.32, 0.72, 0, 1]` for premium feel.

### Phase 3: Premium New Tab Page Upgrade (May 2026)
- **Problem:** Home/New Tab screen felt plain and lacked productivity utilities.
- **Solution:** Redesigned the screen to be minimal by default, featuring a large digital clock (12h/24h), geolocation weather details + forecast, and a spotlight search bar with built-in calculator, quick commands, and local history/bookmarks suggestion matching. Added a sliding widgets panel (Focus Tasks checklist, Notepad scratchpad, tab RAM analytics, custom theme/hex/Unsplash URL background loader) built with a performance-safe solid background.

### Phase 4: Butter-Smooth Sidebar Animation (May 2026)
- **Problem:** Expanding the vertical sidebar caused noticeable jitter and 1-frame flickering.
- **Solution:** 
  1. Eliminated dual IPC racing by relying purely on Framer Motion's `onUpdate` to drive the BrowserView's left offset.
  2. Disabled expensive GPU `backdrop-filter` via a `.sidebar-animating` class toggle during motion.
  3. Throttled the native `setAutoResize` bounds-fighting during rapid animation and implemented bounds caching in `BrowserViewManager` to save IPC and IPC-recomputation cycles.
- **Result:** Glitch-free, 60fps native View resizing mirroring the UI edge exactly.

### Phase 5: Multi-Window IPC Schema Realignment & Test Stability (May 2026)
- **Problem:** The introduction of multi-window windowId signatures broke typechecking across navigation/layout files. Additionally, the runtime `ipc-guard.ts` schemas rejected incoming window and shell sizing payloads. Tests also suffered from temporal dead zone reference errors and uninitialized SQLite database calls.
- **Solution:**
  1. Passed `windowId` properties across all frontend tab creation, navigation, and zoom calls.
  2. Restructured the Zod validation schemas in `ipc-guard.ts` to expect `windowId` in the payloads.
  3. Resolved test issues using `vi.hoisted` to declare the mock window list before Electron mocks run, mock database dependencies, and register window associations.
- **Result:** Clean TypeScript compilation, all 215 unit tests passing, and error-free runtime browser initialization.

### Phase 6: Per-Site Brave-Style Shields & Borderless Design Language Alignment (May 2026)
- **Problem:** Ad blocker was global only and restricted to 20 domains. Popovers (Omnibox Shields, Site Permissions) utilized solid dividers and borders which broke user design guidelines. Also, Vitest was failing due to missing `onHeadersReceived` mock.
- **Solution:**
  1. Refactored the ad-blocker toggle to work per-site, tracking and saving the state under the `'adblock'` permission setting in SQLite, mapping `webContentsId` requests to the initiating tab's hostname.
  2. Expanded the static ad blocker blocking ruleset to over 100+ highly popular ad serving, telemetry, and tracking hosts.
  3. Redesigned the Omnibox Shields Popover and `SitePermissionsPopover` layout to remove solid outlines and horizontal rules, utilizing backdrop blurring, soft shadow elevations (`shadow-soft-xl`), and shaded footers (`bg-black/[0.03] dark:bg-white/[0.03]`) instead.
  4. Corrected the Vitest failing tests in `session-policy.test.ts` by adding a mock for `onHeadersReceived`.
- **Result:** Fully passing test suite, robust Brave-style per-site shields with dynamic reloading, and a stunning borderless UI popover styling.

### Phase 7: Core Feature Upgrade (May 2026)
- **Problem:** Missing essential browser user features including print, page source viewing, closed-tab restoration, custom context menus, and enabled devtools buttons.
- **Solution:** 
  1. Implemented secure `IPC.Print` mapping directly to `view.webContents.print()`, complete with keyboard shortcuts (`Ctrl+P`) and menu access.
  2. Implemented dynamic page source viewing (`chrome://view-source`) that fetches source HTML securely through main-process IPC `document.documentElement.outerHTML`, rendering the code inside a beautiful premium dark page with options for real-time word wrap, line numbers, and copy actions.
  3. Added a LIFO stack `closedTabsStack` capped at 50 closed tabs in the main process, saving active URLs and titles to support tab recovery (`Ctrl+Shift+T`).
  4. Intercepted web page clicks using the `context-menu` event to render a rich dynamic native context menu with actions matching current user focus (link-aware, image-aware, text-aware, edit-aware, print, page source, inspect).
  5. Unblocked the Developer Tools item in the settings window, mapping it to trigger the detached devtools.
- **Result:** TypeScript compiles flawlessly, all 229 Vitest unit tests pass with zero regressions, and the user gains a fully premium browser experience with robust native functionalities.

### Phase 8: Smart Tab Grouping & AI Auto-Categorization (May 2026)
- **Problem:** Tabs list gets cluttered quickly and users must manually create groups, select matching colors, and assign tabs one-by-one.
- **Solution:** 
  1. Implemented a robust local heuristic parser for offline domain-based auto-grouping and semantic categorization (Development, Social, Entertainment, Research, Shopping).
  2. Implemented AI-driven online semantic classification using `aiService.ts` that prompts LLMs with active unpinned tab details and parses grouped arrays.
  3. Built `<AutoGroupUndoBanner />` bottom-right toast with Framer Motion slide transitions to let users undo tab clustering instantly.
  4. Added a modern Sparkles lightning action button to the horizontal `TabStrip` next to the new tab button, and placed a context action item inside the tab context menu.
  5. Integrated real-time domain auto-grouping into `onNavState` updates in `App.tsx` that auto-groups navigated tabs matching active domains.
- **Result:** TypeScript builds seamlessly, all **238 unit tests pass with zero failures**, and the browser boasts premium, responsive, reversible tab grouping features.

### Phase 9: Incognito Ephemeral Session Cleanup & Standalone PWA Installation (May 2026)
- **Problem:** Incognito sessions were disk-persisted under partition names prefixed with `persist:`, leaving traces of browsing history, cache, and cookies on the local disk. Also, there was no option to install web pages as standalone desktop applications (PWAs) in dedicated, frameless windows.
- **Solution:**
  1. Refactored incognito partition management in `main.ts` from `persist:incognito-${windowId}` to strictly in-memory `incognito-${windowId}` and wired window `closed` handlers to perform a secure, explicit `clearStorageData()` call purging all in-memory cache, cookies, local storage, and service worker traces.
  2. Implemented secure Zod-validated PWA installation IPC channels (`browser:install-pwa` and `browser:show-pwa-install-prompt`) to transport installation triggers securely.
  3. Created a premium borderless, glassmorphic `<PwaInstallModal />` confirmation dialog prompting the user to name the application before installing.
  4. Extended `createWindow` in `main.ts` to support launching dedicated standalone windows with native borders (`frame: true`) and auto-hidden menus (`autoHideMenuBar: true`).
  5. Tailored `BrowserViewManager` bounds calculations so that PWA window browser views expand to 100% full-viewport size, completely bypassing vertical sidebars, bookmarks bars, and horizontal address/tab bars.
- **Result:** Pure TypeScript compilation, all **266 Vitest unit tests pass with 100% success**, and the browser features standard-compliant, secure private browsing and fully premium native PWA installation capabilities.

### Phase 10: Compilation Cleanup & Successful Development Launch (May 2026)
- **Problem:** Browser failed to launch due to TypeScript compilation errors in `chrome-importer.ts` (incorrect type import) and `updater.ts` (invalid relative path).
- **Solution:** 
  1. Corrected the `Bookmark` type import in `electron/import/chrome-importer.ts` to reference the shared `tab-types.ts` directly.
  2. Fixed the relative import path for `ipc-types.ts` in `electron/updater.ts`.
  3. Verified the fix by running a manual `npm run build:electron` before launching with `npm run dev`.
- **Result:** TypeScript builds flawlessly, all compilation errors are resolved, and the browser launches successfully in the development environment.

### Phase 11: Premium Feature Suite (May 2026)
- **Problem:** Missing advanced tools: command palette, page source viewer, closed tab recovery stack, page actions/AI integrations, custom glass theme, and split-pane viewport views.
- **Solution:** 
  1. Implemented a Raycast-like Zen Command Palette (`Ctrl+K`) supporting tab searches and quick commands.
  2. Implemented dynamic page source viewing (`chrome://view-source`) that fetches source HTML securely through main-process IPC `document.documentElement.outerHTML`, rendering the code inside a beautiful premium dark page with options for real-time word wrap, line numbers, and copy actions.
  3. Added a LIFO stack `closedTabsStack` capped at 50 closed tabs in the main process, saving active URLs and titles to support tab recovery (`Ctrl+Shift+T`).
  4. Added action items extraction and code explanation to the AI Assistant View.
  5. Implemented a Brave-like stats dashboard (`chrome://privacy`) featuring live area charts of blocked request counts.
  6. Added split view side-by-side tab layout in BrowserViewManager.
  7. Added custom glass blur/opacity sliders in Settings -> Appearance.
- **Result:** TypeScript compiles flawlessly, all 269 Vitest unit tests pass with zero regressions, and the user gains a fully premium browser experience with robust native functionalities.

### Phase 12: Sandbox, CORS, & AI Security Upgrades (May 2026)
- **Problem:** The PDF viewer `<embed>` tag failed due to main window sandbox restrictions (`sandbox: true`). Reader Mode suffered from client-side CORS blockers and lost session states when fetching HTML. AI API keys were exposed in cleartext in the renderer's settings store.
- **Solution:**
  1. Redirected `chrome://pdf?url=...` navigations to load the PDF URL inside the tab's native `BrowserView` (which supports plugins) instead of an `<embed>` tag in the main window, and adjusted `updateBoundsForTab` to shift the view bounds by 48px vertically to overlay perfectly underneath the custom React PDF toolbar.
  2. Refactored `IPC.FetchHtml` to fetch target page HTML using Electron's `session.fetch(url)` which automatically propagates session cookies and preserves authentication contexts.
  3. Masked `aiApiKey` in settings returned to the frontend as `'••••••••'`, decrypting it via `safeStorage` at-rest exclusively on the main process during API calls. Redesigned the settings interface to provide a read-only mask with an explicit "Clear Key" action.
  4. Added Zod schema validation to AI and FetchHtml channels in `ipc-guard.ts` and corresponding tests in `ipc-guard.test.ts`.
- **Result:** Fully passing Vitest suite with 275 tests, robust security isolation, and smooth PDF and Reader Mode functionality.

### Phase 13: Media Router & Chromecast Launching (May 2026)
- **Problem:** Chromecast device discovery on local networks was fragile and didn't support multi-adapter interface query binding. Additionally, Chromecast launches on port 8009 (Google Cast v2 TLS protocol) were unbacked, using unsupported HTTP DIAL requests on port 8008 instead.
- **Solution:**
  1. Updated mDNS discovery to query all active IPv4 interfaces via `os.networkInterfaces()`, binding multicast memberships on each interface to support discovery across Wi-Fi, Ethernet, and virtual network adapters.
  2. Implemented a custom pure-JS Protobuf serializer to build valid `CastMessage` packets with the required 4-byte big-endian length prefix.
  3. Developed `chromecastLaunch()` utilizing secure `tls.connect` to handle the v2 connection handshake and `LAUNCH` request over port 8009, automatically terminating the socket after a 2-second timeout to conserve resources.
  4. Built unit tests in `cast.test.ts` to mock and verify correct launch routing and Protobuf packet delivery.
- **Result:** Pure TypeScript compilation, all **277 Vitest unit tests pass with 100% success**, enabling robust and portable local media casting.

### Phase 14: Detailed Bookmarks & History Manager Upgrades (May 2026)
- **Problem:** Bookmarks folder system was flat and lacked visual hierarchies or custom movement. History was flat with only single removals. Backup features (import/export) were completely missing.
- **Solution:**
  1. Implemented recursive folder path updates in `renameFolder` and `deleteFolder` using SQLite LIKE queries for path patterns.
  2. Implemented `bookmarks-serializer.ts` supporting Netscape Bookmarks HTML file generation and parsing.
  3. Created secure main-process handlers for HTML/JSON import and export, wrapping Electron `dialog.showSaveDialog` and `dialog.showOpenDialog` attached to active windows.
  4. Expanded Bookmarks view with collapsible folder trees, drag-and-drop reps/nesting, list drag-and-drop re-ordering, checkbox bulk selections, and sliding top actions.
  5. Expanded History view with checkboxes, date range filtering (with date pickers), and backup buttons.
- **Result: TypeScript builds flawlessly, all **278 Vitest unit tests pass with 100% success**, providing a premium browser-wide Bookmarks and History management system.

### Phase 15: Vertical Sidebar Minimization & Transition Fix (May 2026)
- **Problem:** When minimizing vertical tabs, the UI would occasionally get stuck in "expanded" mode (showing icons + first letter of text) instead of flipping to "icon-only" rail mode. This was caused by a state synchronization race condition where the visual collapsed state only updated after the animation finished, and failed if the target ref had already been updated.
- **Solution:** 
  1. Refactored `VerticalTabStrip.tsx` to update the `isVisuallyCollapsed` state immediately upon toggle click, allowing CSS transitions for text (200ms) to run in parallel with the sidebar width animation (220ms).
  2. Adjusted the dragging threshold to flip to icon mode as soon as the width drops below the 120px snap threshold.
  3. Hardened `VerticalTabItem.tsx` by adding `invisible` and `inline-block` to the title span when collapsed to ensure it is completely clipped and doesn't interfere with icon centering.
- **Result:** Crystal clear, perfectly centered icon-only rail in minimized mode with butter-smooth transitions. All 292 unit tests passing.

### Phase 16: Reliable Sleeping Tab Recovery & Reload Fallback (May 2026)
- **Problem:** Sleeping tabs that were awoken would occasionally get stuck on a blank page (`about:blank`) if the initial restoration failed or was interrupted. Furthermore, the standard "Reload" button would fail to fix the state because native reloads do not trigger if a page has not yet committed.
- **Solution:** 
  1. Enhanced `reload()` and `hardReload()` in `BrowserViewManager` to inspect the current `WebContents` URL.
  2. Implemented a fallback mechanism: if the tab is blank or uncommitted, the manager now explicitly calls `.loadURL()` using the saved `snapshotUrl` instead of the native `.reload()`.
  3. Added a final fallback to `chrome://newtab` if no snapshot URL exists, ensuring the browser never leaves the user on a dead blank screen.
- **Result:** 100% reliable tab recovery. Users can now always "kick-start" a stuck or sleeping tab by simply hitting the refresh button.

### Phase 17: Hover-to-Expand Vertical Tab Preview (May 2026)
- **Problem:** When vertical tabs are minimized to a thin icon-only rail, users had to click the expand button to see tab titles or reorder tabs, which caused the native webview to resize and "jump".
- **Solution:** 
  1. Implemented a floating `CollapsedTabPreview` flyout triggered by hovering over the minimized rail (>400ms).
  2. The flyout is rendered as a `z-index: 50` overlay, sliding in above the webview without forcing a layout shift.
  3. Integrated full `Reorder.Group` interaction into the flyout, allowing users to reorder tabs directly within the preview.
  4. Added synchronized scroll shadows and smooth Framer Motion transitions (`x: -10` slide-in) for a premium feel.
- **Result:** Effortless tab management in minimized mode. Users can now view, switch, and reorder tabs via hover, while keeping the webview layout perfectly stable.

### Phase 18: Premium Minimalist New Tab Page Redesign (June 2026)
- **Problem:** The home/new tab page was cluttered with wallpaper attributions, search engine logo overlays, standard layout links (Gmail, Images, Google Labs, profile shortcuts), and lacked a premium centered layout suited for productivity.
- **Solution:**
  1. Redesigned `NewTabPage.tsx` with a refined, centered, and responsive fixed layout.
  2. Implemented a dynamic header greeting based on time of day ("Good morning, Papan", "Good afternoon, Papan", "Good evening, Papan") and subtitle ("What do you want to build today?").
  3. Styled the search input as a large glassmorphism search bar (semi-transparent black with high backdrop blur, subtle border, white/40 placeholder text, and custom hover/focus borders).
  4. Redesigned the shortcut grid to display exactly 8 curated apps (LeetCode, ChatGPT, Claude, LM Arena, Gmail, YouTube, LinkedIn, Testbook) using premium glassmorphic cards with smooth hover scale animations and 24px border radius.
  5. Built a collapsible recent tabs panel that is hidden by default and expands smoothly using Framer Motion to display recently visited items.
  6. Added a floating left sidebar vertical rail displaying essential browser links (History, Bookmarks, Downloads, Terminal, Settings, and Customize Theme) with custom glassmorphic hover tooltips.
  7. Refactored `NTPBackground.tsx` to apply blur (30px) and scale (1.1) to default and image backgrounds, and overlaid a deep gradient transition for a rich, calm, dark-refined theme.
- **Result:** TypeScript compiles flawlessly, all 428 Vitest unit tests pass with zero regressions, and the new tab page is transformed into a gorgeous, productivity-first dashboard.

### Phase 19: New Tab Page Redundancy Cleanup & Sidebar Removal (June 2026)
- **Problem:** The newly added left floating sidebar on the New Tab Page (NTP) was redundant and visually overlapped/clashed with the browser window's main collapsible vertical tab strip. Additionally, layout offsets applied to NTP content created visual misalignment when the sidebar was disabled/removed.
- **Solution:**
  1. Removed the redundant NTP left sidebar markup and the `SidebarItem` helper component from `NewTabPage.tsx`.
  2. Removed unused icon imports and layout state calculations (`isVerticalLayout` content translation offset) to restore perfect center alignment of the main dashboard container.
  3. Restored access to theme configuration by placing a floating glassmorphic "Customize Theme" button in the bottom-right corner of the page that toggles the settings panel.
- **Result:** TypeScript compiles cleanly, all 428 Vitest unit tests pass with 100% success, and the new tab page offers a clean, non-cluttered, centered, and premium workspace.

### Phase 20: Toolbar Redundancy Cleanup (June 2026)
- **Problem:** Right-side browser toolbar was cluttered with several niche features (Cast, Tab Stacks, Memory indicator, User Profiles, and Media Control Hub) that the user found redundant/low-utility.
- **Solution:**
  1. Removed the JSX elements for `<MemoryButton />`, Cast `<Tooltip>`, `<MediaButton />`, Profiles `<Tooltip>`, and Tab Stacks `<Tooltip>` from [PageActions.tsx](file:///C:/Users/Papan%20Ghosh/Desktop/Projects/chrome%20clone/src/components/toolbar/PageActions.tsx).
  2. Cleaned up all unused imports, state variables, and event handlers in [PageActions.tsx](file:///C:/Users/Papan%20Ghosh/Desktop/Projects/chrome%20clone/src/components/toolbar/PageActions.tsx).
- **Result:** TypeScript compiles cleanly and all 428 Vitest unit tests pass with 100% success. The right-hand actions bar is now minimal, clean, and productivity-focused.

### Phase 21: Customize Chrome Panel Header Rename (June 2026)
- **Problem:** The Customize panel header title was simply "Customize", which did not match the user's screenshots displaying "Customize Chrome".
- **Solution:** Updated the panel header title and `aria-label` to "Customize Chrome" in [CustomizeChromePanel.tsx](file:///C:/Users/Papan%20Ghosh/Desktop/Projects/chrome%20clone/src/components/newtab/CustomizeChromePanel.tsx). The panel already hosts the close `X` button which functions correctly.
- **Result:** TypeScript compiles cleanly and all 428 Vitest unit tests pass with 100% success, maintaining full functionality of the close button.

## 📋 Ongoing Constraints & Mandates
- Always check shadow-soft elements.
- After modifying Electron main-process logic, always test with `npm run dev` to ensure native bindings are still valid.
- Maintain the ID format for knowledge graph nodes: `{stem}_{entity}`.

---
*This file is updated at the end of every significant iteration.*
