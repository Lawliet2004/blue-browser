# Chrome Clone

A premium Chrome browser clone built with **Electron + React + TypeScript + Vite + Tailwind**.

---

## 🚀 Launching the browser

> **For AI agents:** the deterministic, do-not-modify-anything launch playbook lives in
> [`AGENTS.md`](./AGENTS.md). Always read it before touching build scripts.

### Development (with hot reload)

```bash
npm install      # only the first time, or after package.json changes
npm run dev
```

This single command:
1. Starts Vite on `http://localhost:5173` (renderer / React).
2. Waits for port 5173 to become ready.
3. Compiles Electron main-process TypeScript (`tsc -p tsconfig.electron.json`).
4. Bundles the three preload scripts with esbuild.
5. Launches Electron in development mode.

The browser window opens automatically. Renderer changes hot-reload; main-process changes require Ctrl+C then `npm run dev` again.

### Production launch

```bash
npm run build
npm run start
```

### Verify the project compiles (no launch)

```bash
npm run typecheck
```

### Run the unit test suite

```bash
npx vitest run
```

---

## 🛠 If launch fails

Try, in this order, stopping as soon as the browser opens:

| # | Recipe | Why |
|---|---|---|
| 1 | `npm run build:electron && npm run dev` | Stale `dist/electron/` bundle |
| 2 | Kill stuck Electron / Vite processes, then `npm run dev` | Previous session didn't clean up |
| 3 | `npm install && npm run dev` | Dependencies drifted |
| 4 | `npx electron-builder install-app-deps && npm run dev` | Native modules (better-sqlite3, node-pty) need rebuild after Electron upgrade |

The full troubleshooting matrix lives in [`AGENTS.md`](./AGENTS.md#-recovery-recipes-when-launch-is-broken).

> **Do not** edit `package.json`, `vite.config.mts`, or any tsconfig to "fix" the launch. They are correct. The Electron dev script hard-codes `tcp:5173` — don't change Vite's port.

---

## 📂 Repo map

```
chrome clone/
├── electron/              # Main process (Node) + preload bridges + IPC handlers
│   ├── main.ts            # Entry point
│   ├── preload.ts         # Renderer ↔ main bridge
│   ├── browser-view-manager.ts
│   ├── ipc-handlers.ts
│   ├── db/                # SQLite-backed stores (history, bookmarks, autofill, …)
│   ├── security/          # IPC guard, session policy, URL policy, app-key
│   ├── sync/              # Google-drive sync + scheduler
│   └── …
├── src/                   # Renderer (React)
│   ├── App.tsx
│   ├── components/        # layout/, tabs/, toolbar/, newtab/, …
│   ├── stores/            # Zustand stores (browser, bookmarks, settings, …)
│   ├── hooks/
│   └── lib/
├── shared/                # Types & utilities used by both processes
├── public/                # Static assets, interstitials, icons
├── AGENTS.md              # ⭐ AI-agent launch & contribution playbook
├── GEMINI.md              # Project memory: architecture, phases, decisions
├── graphify-out/          # Code-graph snapshot (graph.json + GRAPH_REPORT.md)
└── package.json
```

---

## 🧠 Architecture highlights

The full architectural log lives in [`GEMINI.md`](./GEMINI.md). Highlights:

- **BrowserView lifecycle** — Hidden tabs are *detached* from the window (`removeBrowserView`), not resized to `0×0`, to avoid Chromium GPU ghosting on Windows.
- **60fps native ↔ React sync** — Sidebar / overlay animations drive native `BrowserView` bounds in real time via Framer Motion's `onUpdate`. Bezier curve `[0.32, 0.72, 0, 1]` for a Brave-like feel.
- **No backdrop blur during animation** — `.sidebar-animating` class disables expensive `backdrop-filter` mid-motion.
- **IPC validation** — Every channel is Zod-validated in `electron/security/ipc-guard.ts`.
- **Per-site shields** — Ad blocker state stored per-hostname in SQLite (`'adblock'` permission).
- **Incognito = ephemeral** — In-memory partition (`incognito-${windowId}`), full `clearStorageData()` on window close.

---

## 🧪 Testing

- Framework: Vitest + jsdom + @testing-library/react.
- ~278 tests across `electron/`, `shared/`, and `src/`.
- All must pass before any commit.

```bash
npx vitest run            # one-shot
npx vitest                # watch mode
npx vitest run path/to    # subset
```

---

## 📜 License

MIT — see `package.json`.
