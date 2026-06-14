// URL helpers used by the renderer (mirrors a small subset of electron/utils)
import { safeDisplayHost } from './idn-safety';

const URL_REGEX = /^(https?:\/\/)?([\w\-]+\.)+[\w]{2,}(:\d+)?(\/.*)?$/i;
const LOCALHOST_REGEX = /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/.*)?$/i;
const ABOUT_REGEX = /^(about|chrome|file|view-source|data):/i;
// Schemes we will not let the renderer render in the omnibox or pass to navigate.
const DANGEROUS_SCHEMES = /^(javascript|data|file|blob|view-source):/i;

export function isInternalUrl(url: string): boolean {
  return /^chrome:\/\//i.test(url);
}

/**
 * Extract the path portion of a chrome:// URL (without query string or hash).
 * `chrome://terminal?shell=cmd` → `terminal`
 * `chrome://settings/appearance` → `settings/appearance`
 */
export function getInternalRoute(url: string): string {
  const stripped = url.replace(/^chrome:\/\//i, '').replace(/\/$/, '');
  return stripped.split(/[?#]/)[0] || 'newtab';
}

/**
 * Extract query-string parameters from a chrome:// URL.
 * `chrome://terminal?shell=powershell&cwd=C:/code` → URLSearchParams
 */
export function getInternalParams(url: string): URLSearchParams {
  const stripped = url.replace(/^chrome:\/\//i, '');
  const idx = stripped.indexOf('?');
  if (idx === -1) return new URLSearchParams();
  const queryPart = stripped.slice(idx + 1).split('#')[0];
  return new URLSearchParams(queryPart);
}

export function isLikelyUrl(input: string): boolean {
  const t = input.trim();
  if (!t) return false;
  if (ABOUT_REGEX.test(t)) return true;
  if (LOCALHOST_REGEX.test(t)) return true;
  if (t.includes(' ')) return false;
  return URL_REGEX.test(t);
}

export function normalizeUrl(input: string): string {
  const t = input.trim();
  if (ABOUT_REGEX.test(t)) return t;
  if (/^https?:\/\//i.test(t)) return t;
  if (LOCALHOST_REGEX.test(t)) return `http://${t}`;
  return `https://${t}`;
}

export function stripProtocolForDisplay(url: string): string {
  if (!url) return '';
  if (isInternalUrl(url)) return '';
  // Replace the host with its safe display form (punycode for spoofy IDNs).
  try {
    const u = new URL(url);
    const safe = safeDisplayHost(u.hostname);
    const portPart = u.port ? `:${u.port}` : '';
    const pathPart = u.pathname === '/' ? '' : u.pathname;
    return `${safe.display}${portPart}${pathPart}${u.search}${u.hash}`.replace(/\/$/, '');
  } catch {
    return url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  }
}

/**
 * True if the URL uses a scheme the omnibox refuses to navigate to
 * (javascript:, data:, file:, blob:, view-source:).
 */
export function hasDangerousScheme(url: string): boolean {
  return DANGEROUS_SCHEMES.test(url.trim());
}

export function getDomain(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

export function isSecureUrl(url: string): boolean {
  return /^https:\/\//i.test(url);
}
