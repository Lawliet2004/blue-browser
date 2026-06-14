/**
 * Renderer-side global error capture.
 *
 * React error boundaries only catch synchronous render-phase errors. Async
 * failures (event handlers, promise rejections, setTimeout callbacks) escape
 * them and would otherwise vanish silently. This installs window-level
 * listeners so those are logged and — when the preload bridge exposes a log
 * sink — forwarded to the main process for persistence (see Task 3).
 */
let installed = false;

function report(kind: 'error' | 'unhandledrejection', message: string, stack?: string): void {
  console.error(`[globalError:${kind}]`, message, stack ?? '');
  // Forward to main-process logger when available (wired in Task 3). No-op otherwise.
  (window as any).bridge?.logRendererError?.({ kind, message, stack });
}

export function installGlobalErrorHandlers(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (e: ErrorEvent) => {
    report('error', e.message || String(e.error), e.error?.stack);
  });

  window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
    const reason = e.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    report('unhandledrejection', message, reason instanceof Error ? reason.stack : undefined);
  });
}
