// URL detection, normalization, and chrome:// internal-page routing.
import type { SearchEngine } from '../../shared/settings-types';

const URL_REGEX = /^(https?:\/\/)?([\w\-]+\.)+[\w]{2,}(:\d+)?(\/.*)?$/i;
const LOCALHOST_REGEX = /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/.*)?$/i;
const IP_REGEX = /^(https?:\/\/)?(\d{1,3}\.){3}\d{1,3}(:\d+)?(\/.*)?$/i;
const ABOUT_REGEX = /^(about|chrome|file|view-source|data):/i;

export function isInternalUrl(url: string): boolean {
  return /^chrome:\/\//i.test(url);
}

export function getInternalRoute(url: string): string | null {
  if (!isInternalUrl(url)) return null;
  const trimmed = url.replace(/^chrome:\/\//i, '').split(/[?#]/)[0].replace(/\/$/, '');
  return trimmed || 'newtab';
}

export function isSecureUrl(url: string): boolean {
  return /^(https|chrome|file):/i.test(url) || url.toLowerCase() === 'about:blank';
}

export function isLikelyUrl(input: string): boolean {
  const t = input.trim();
  if (!t) return false;
  if (ABOUT_REGEX.test(t)) return true;
  if (LOCALHOST_REGEX.test(t)) return true;
  if (IP_REGEX.test(t)) return true;
  if (t.includes(' ')) return false;
  return URL_REGEX.test(t);
}

export function normalizeUrl(input: string): string {
  const t = input.trim();
  if (ABOUT_REGEX.test(t)) return t;
  if (/^https?:\/\//i.test(t)) return t;
  if (LOCALHOST_REGEX.test(t) || IP_REGEX.test(t)) return `http://${t}`;
  return `https://${t}`;
}

export function buildSearchUrl(engine: SearchEngine, query: string): string {
  const q = encodeURIComponent(query.trim());
  if (engine.url.includes('%s')) return engine.url.replace('%s', q);
  return engine.url + q;
}

/**
 * Resolve raw omnibox input into a navigatable URL.
 * If input is a URL, normalize it. Otherwise, build a search query.
 */
export function resolveInput(input: string, engine: SearchEngine): string {
  if (isLikelyUrl(input)) return normalizeUrl(input);
  return buildSearchUrl(engine, input);
}

export function stripProtocolForDisplay(url: string): string {
  if (!url) return '';
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

export function getDomain(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}
