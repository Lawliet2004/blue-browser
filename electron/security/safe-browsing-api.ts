/**
 * Google Safe Browsing v4 Lookup API client.
 *
 * Uses the ThreatMatches:find endpoint to check URLs against Google's
 * real-time blocklist.  The Lookup API is free for up to 10 000 queries/day
 * and requires no local list downloads — ideal for a browser clone.
 *
 * https://developers.google.com/safe-browsing/v4/lookup-api
 */

const THREAT_TYPES = [
  'MALWARE',
  'SOCIAL_ENGINEERING',
  'UNWANTED_SOFTWARE',
  'POTENTIALLY_HARMFUL_APPLICATION',
] as const;

const API_BASE = 'https://safebrowsing.googleapis.com/v4';

/** In-memory LRU-like cache so repeated checks on the same URL skip the wire. */
const cache = new Map<string, boolean>();
const CACHE_MAX = 2000;

export function isUrlMaliciousViaApi(url: string, apiKey: string): Promise<boolean> {
  const cached = cache.get(url);
  if (cached !== undefined) return Promise.resolve(cached);

  return doLookup(url, apiKey);
}

async function doLookup(url: string, apiKey: string): Promise<boolean> {
  try {
    const body = {
      client: { clientId: 'chrome-clone', clientVersion: '0.1.0' },
      threatInfo: {
        threatTypes: [...THREAT_TYPES],
        platformTypes: ['ANY_PLATFORM'],
        threatEntryTypes: ['URL'],
        threatEntries: [{ url }],
      },
    };

    const resp = await fetch(
      `${API_BASE}/threatMatches:find?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );

    if (!resp.ok) {
      console.warn('[safe-browsing-api] HTTP', resp.status, await resp.text().catch(() => ''));
      setCached(url, false);
      return false;
    }

    const data: any = await resp.json();
    const matches = data?.matches?.length > 0;

    setCached(url, matches);
    return matches;
  } catch (err) {
    console.warn('[safe-browsing-api] fetch failed:', err);
    setCached(url, false);
    return false;
  }
}

function setCached(url: string, result: boolean): void {
  if (cache.size >= CACHE_MAX) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(url, result);
}

/** Clear the entire cache (e.g. when API key changes). */
export function clearApiCache(): void {
  cache.clear();
}
