# AGENTS.md — AI Agent Playbook

> **For any AI/automation tool (Kiro, Claude, Gemini, Codex, Cursor, Copilot, Aider, Droid, Trae, OpenClaude, etc.) operating in this repo.**
>
> If the user asks you to **launch / run / start / open the browser**, follow the
> recipes below **verbatim**. Do **not** modify build scripts, `package.json`,
> `vite.config.mts`, `tsconfig.electron.json`, or any other launch infrastructure.
> They are already correct.

---

## 🛠 Tool: `launch_browser`

**Purpose:** Start the Chrome Clone browser in development mode with hot reload.

**Pre-conditions:**
- Working directory is the repo root (`chrome clone/`).
- `node_modules/` exists. If missing, run `npm install` first.
- No other Vite dev server is bound to port `5173`.
- OS: Windows (PowerShell or cmd), macOS, or Linux. `cross-env` handles platform differences.

**Command (single source of truth):**

```bash
npm run dev
```

**That's it.** This command:
1. Spawns Vite on `http://localhost:5173` for the renderer (React).
2. `wait-on` blocks until `tcp:5173` is reachable.
3. Compiles Electron main + IPC TypeScript via `tsc -p tsconfig.electron.json`.
4. Bundles the three preload scripts (`preload.ts`, `bv-preload.ts`, `interstitial-preload.ts`) with esbuild.
5. Launches Electron in `NODE_ENV=development` and opens the browser window.

**Do NOT do any of these (common AI mistakes):**
- ❌ Don't run `electron .` directly — it will fail because `dist/electron/electron/main.js` may be stale.
- ❌ Don't run `npm run start` for development — that's the production launcher and expects a built bundle.
- ❌ Don't edit `vite.config.mts` or any tsconfig to "fix" things before trying `npm run dev`.
- ❌ Don't kill or restart the dev server unless the user asks. HMR handles renderer changes; main-process changes need a manual restart.
- ❌ Don't `npm install` unless `node_modules` is missing or `package.json` was just edited.

**Expected first-launch indicators (success):**
```
[vite]  VITE v5.x.x  ready in <ms> ms
[vite]  ➜  Local:   http://localhost:5173/
[electron]   dist\electron\electron\preload.js  ~20kb
[electron]   dist\electron\electron\bv-preload.js  ~32kb
[electron] [main] Electron module debug: { hasApp: true, ... }
```

**Known benign warnings (ignore):**
- `ERROR:cache_util_win.cc(20)] Unable to move the cache: Access is denied.` — Chromium GPU cache lock on Windows. Browser still launches.
- `DeprecationWarning: The util._extend API is deprecated.` — Comes from a transitive dep.

---

## 🔧 Tool: `launch_browser_production`

**Purpose:** Start the browser from a production-built bundle (no Vite, no HMR).

**Command:**

```bash
npm run build
npm run start
```

Use this only when the user explicitly asks for a production launch or to test the packaged app behavior.

---

## 🩺 Tool: `verify_buildable`

**Purpose:** Confirm the project compiles before attempting `launch_browser`.
Run this when the user reports launch failures, or before making non-trivial changes.

**Command:**

```bash
npm run typecheck
```

This runs `tsc --noEmit` for both the renderer and the Electron main process. If it exits 0, `npm run dev` will not fail on type errors.

If `typecheck` passes but the previous launch failed with a TS error from the Electron side specifically, also run:

```bash
npm run build:electron
```

This surfaces compile errors that the `concurrently` wrapper sometimes swallows during `npm run dev`. (See `GEMINI.md` → Phase 10.)

---

## 🧪 Tool: `run_tests`

**Purpose:** Vitest unit tests.

```bash
npx vitest run
```

There are ~278+ tests. They must all pass before any commit.

---

## 🔁 Recovery recipes (when launch is broken)

Try these **in order**, stopping as soon as the browser launches:

1. **Stale build artifacts:**
   ```bash
   npm run build:electron
   npm run dev
   ```

2. **Stuck Vite / Electron processes (Windows):**
   ```powershell
   Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force
   Get-Process node     -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -eq '' } | Stop-Process -Force
   npm run dev
   ```
   On macOS/Linux: `pkill -f electron; pkill -f vite; npm run dev`

3. **Dependencies drifted:**
   ```bash
   npm install
   npm run dev
   ```

4. **Native module mismatch (better-sqlite3 / node-pty after Electron upgrade):**
   ```bash
   npx electron-builder install-app-deps
   npm run dev
   ```

5. **Port 5173 already in use:** find and kill the offending process, or restart the machine. Do **not** change the port in `vite.config.mts` — the Electron dev script hard-codes `tcp:5173`.

---

## 📂 Where launch behavior is defined

If you absolutely must understand or modify the launch flow, these are the only files involved:

| File | Role |
|---|---|
| `package.json` → `scripts.dev` | Top-level concurrently runner |
| `package.json` → `scripts.dev:renderer` | Vite |
| `package.json` → `scripts.dev:electron` | wait-on → tsc → preload bundle → electron |
| `vite.config.mts` | Vite config (port 5173) |
| `tsconfig.electron.json` | Electron main-process TS config |
| `electron/main.ts` | Electron entry point |
| `electron/preload.ts` | Renderer ↔ main IPC bridge |

Touching anything else to "fix the launch" is almost always wrong.

---

## 🧭 General agent rules for this repo

1. **Read `GEMINI.md` first** — it is the project's running memory of architectural decisions and prior fixes.
2. **Check `graphify-out/graph.json` / `GRAPH_REPORT.md`** before proposing structural changes.
3. **Run `npm run typecheck` after edits** to Electron or shared TS — it's fast and catches most regressions.
4. **Don't edit launch scripts.** If you think they're broken, you're almost certainly wrong; re-read this file.
5. **Match existing code style** (2-space indent, single quotes, semicolons, Tailwind for styling).
