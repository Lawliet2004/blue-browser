/**
 * Hash a string into a deterministic hue (0-360).
 * Used to give domain-letter favicons stable colors.
 */
export function hashStringToHue(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 360;
}

/**
 * Generate a CSS color (HSL) from a domain string.
 */
export function colorForDomain(domain: string, sat = 70, light = 55): string {
  return `hsl(${hashStringToHue(domain)}, ${sat}%, ${light}%)`;
}

export function firstLetter(s: string): string {
  if (!s) return '?';
  const trimmed = s.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  return (trimmed[0] || '?').toUpperCase();
}

// ---------------------------------------------------------------------------
// Favicon resolution pipeline
// ---------------------------------------------------------------------------

export type FaviconResult = { url: string; source: string } | null;

const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const PROBE_TIMEOUT_MS = 4000;

// In-memory cache: domain → resolved favicon URL (null = known failure)
const faviconCache = new Map<string, string | null>();
const cacheTimestamps = new Map<string, number>();

// Deduplicate concurrent probes for the same domain
const inflightFetches = new Map<string, Promise<FaviconResult>>();

/**
 * Probe whether an image URL loads successfully within a timeout.
 */
function probeImage(url: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = (result: boolean) => {
      if (settled) return;
      settled = true;
      img.src = '';
      resolve(result);
    };
    const timer = setTimeout(() => done(false), timeoutMs);
    img.onload = () => { clearTimeout(timer); done(true); };
    img.onerror = () => { clearTimeout(timer); done(false); };
    img.src = url;
  });
}

/**
 * Build ordered list of candidate favicon URLs for a domain.
 */
export function faviconCandidates(domain: string): string[] {
  return [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`,
    `https://favicon.im/${encodeURIComponent(domain)}`,
    `https://icons.duckduckgo.com/ip3/${domain}.ico`,
    `https://${domain}/favicon.ico`,
  ];
}

/**
 * Resolve the best favicon URL for a domain.
 * Checks cache first, then probes candidates in order.
 * Returns the first working URL, or null if all fail.
 */
export async function resolveFavicon(domain: string): Promise<FaviconResult> {
  if (!domain) return null;

  // Check cache with TTL
  const cached = faviconCache.get(domain);
  const ts = cacheTimestamps.get(domain);
  if (cached !== undefined && ts !== undefined && Date.now() - ts < CACHE_TTL) {
    return cached ? { url: cached, source: 'cache' } : null;
  }

  // Deduplicate concurrent requests for the same domain
  const inflight = inflightFetches.get(domain);
  if (inflight) return inflight;

  const promise = probeCandidates(domain);
  inflightFetches.set(domain, promise);
  try {
    return await promise;
  } finally {
    inflightFetches.delete(domain);
  }
}

async function probeCandidates(domain: string): Promise<FaviconResult> {
  const candidates = faviconCandidates(domain);

  for (const url of candidates) {
    const ok = await probeImage(url, PROBE_TIMEOUT_MS);
    if (ok) {
      faviconCache.set(domain, url);
      cacheTimestamps.set(domain, Date.now());
      return { url, source: 'network' };
    }
  }

  // All candidates failed — cache null to avoid re-probing for TTL
  faviconCache.set(domain, null);
  cacheTimestamps.set(domain, Date.now());
  return null;
}

/**
 * Synchronous cache lookup — returns cached URL immediately or null.
 * Used by the component to avoid showing fallback when a cached result exists.
 */
export function getCachedFavicon(domain: string): string | null {
  const cached = faviconCache.get(domain);
  const ts = cacheTimestamps.get(domain);
  if (cached !== undefined && ts !== undefined && Date.now() - ts < CACHE_TTL) {
    return cached;
  }
  return null;
}

/**
 * Mark a favicon URL as failed so the cache entry is cleared.
 * The next resolve will re-probe.
 */
export function markFaviconFailed(domain: string, _url: string): void {
  faviconCache.delete(domain);
  cacheTimestamps.delete(domain);
}
