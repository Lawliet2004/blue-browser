/**
 * Main-process URL safety policy.
 *
 * Scope: any URL coming from the renderer (omnibox, IPC) before it reaches
 * the BrowserView. Also any URL the BrowserView itself tries to navigate to
 * (will-navigate / will-redirect / window-open).
 *
 * Threats addressed:
 *   - `javascript:` URLs in the omnibox → arbitrary script in the page context
 *   - `data:text/html,...` URLs → bypass site policies, phishing
 *   - `file://` URLs → local file disclosure
 *   - `chrome://` URLs from web content → escalate into our internal pages
 *   - Reserved Electron schemes (e.g. `electron-builder://`)
 */

const ALLOWED_NAV_PROTOCOLS = new Set([
  'http:',
  'https:',
  'about:', // about:blank
]);

const INTERNAL_PROTOCOL = 'chrome:'; // only allowed when the omnibox itself initiates

/**
 * Decide if a URL is safe to navigate the BrowserView to.
 * Returns reason string when blocked, null when safe.
 */
export function blockReasonForNav(url: string, allowInternal = false): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'invalid-url';
  }

  if (allowInternal && parsed.protocol === INTERNAL_PROTOCOL) return null;
  if (ALLOWED_NAV_PROTOCOLS.has(parsed.protocol)) return null;

  // Anything else is dangerous in this context
  if (parsed.protocol === 'javascript:') return 'javascript-url';
  if (parsed.protocol === 'data:') return 'data-url';
  if (parsed.protocol === 'file:') return 'file-url';
  if (parsed.protocol === 'chrome:') return 'internal-from-web';
  return `blocked-protocol:${parsed.protocol}`;
}

/**
 * Safe to navigate from the omnibox? (Allows http/https/about/chrome/file.)
 */
export function blockReasonForOmnibox(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'invalid-url';
  }
  // Block file: protocol to prevent local file disclosure
  if (parsed.protocol === 'file:') return 'file-url';
  return blockReasonForNav(url, true);
}

/**
 * For URLs about to be loaded inside a BrowserView from web content
 * (link click, redirect, window.open). Internal pages are never allowed here.
 */
export function blockReasonForBrowserViewNav(
  url: string,
  currentUrl?: string,
  allowFile = false
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'invalid-url';
  }

  if (parsed.protocol === 'file:') {
    if (allowFile) return null;
    if (currentUrl) {
      try {
        const parsedCurrent = new URL(currentUrl);
        if (parsedCurrent.protocol === 'file:') {
          return null;
        }
      } catch {}
    }
    return 'file-url';
  }

  return blockReasonForNav(url, false);
}
