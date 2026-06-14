import { isUrlMaliciousViaApi, clearApiCache } from './safe-browsing-api';
import { getAllSettings, getSafeBrowsingApiKey } from '../db/settings';

/** Hardcoded blocklist used when the user has Standard protection (no API key). */
const BUILTIN_MALICIOUS = new Set([
  'malware-test.com',
  'phishing-test.com',
  'untrusted-scam.org',
  'badsite.com',
  'malicious-domain.xyz',
  // Common known-bad domains (curated subset — API provides the full list)
  'malware-traffic-analysis.net',
  'badware.org',
  'malware-sample.com',
]);

const bypassedOrigins = new Set<string>();

/**
 * Check a URL against the active Safe Browsing provider.
 *
 * - **Enhanced** mode uses the Google Safe Browsing v4 Lookup API if an API
 *   key is configured; falls back to the built-in list otherwise.
 * - **Standard** mode only checks the built-in list.
 */
export async function isMaliciousUrl(profileId: string, urlStr: string): Promise<boolean> {
  try {
    const settings = getAllSettings(profileId);
    const url = new URL(urlStr);
    const host = url.hostname.toLowerCase();

    // 1. Always check the built-in list first (fast, no network).
    if (checkBuiltin(host)) return true;

    // 2. Enhanced mode — Google Safe Browsing API.
    if (settings.safeBrowsing === 'enhanced') {
      const apiKey = getSafeBrowsingApiKey(profileId);
      if (apiKey) {
        return isUrlMaliciousViaApi(urlStr, apiKey);
      }
    }
  } catch {
    /* invalid URL — not malicious by definition */
  }

  return false;
}

function checkBuiltin(host: string): boolean {
  return Array.from(BUILTIN_MALICIOUS).some(
    (domain) => host === domain || host.endsWith('.' + domain),
  );
}

/** Synchronous version for call-sites that cannot await (fallback, built-in only). */
export function isMaliciousUrlSync(urlStr: string): boolean {
  try {
    const url = new URL(urlStr);
    return checkBuiltin(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isBypassed(urlStr: string): boolean {
  try {
    const url = new URL(urlStr);
    const host = url.hostname.toLowerCase();
    return bypassedOrigins.has(host);
  } catch {
    return false;
  }
}

export function addBypass(urlStr: string): void {
  try {
    const url = new URL(urlStr);
    const host = url.hostname.toLowerCase();
    bypassedOrigins.add(host);
  } catch { /* ignore */ }
}

export function clearBypasses(): void {
  bypassedOrigins.clear();
}
