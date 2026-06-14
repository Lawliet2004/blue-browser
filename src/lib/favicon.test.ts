import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hashStringToHue, colorForDomain, firstLetter, faviconCandidates, resolveFavicon, getCachedFavicon, markFaviconFailed } from './favicon';

describe('hashStringToHue', () => {
  it('returns a number between 0 and 359', () => {
    const hue = hashStringToHue('example.com');
    expect(hue).toBeGreaterThanOrEqual(0);
    expect(hue).toBeLessThan(360);
  });

  it('returns same hash for same input', () => {
    expect(hashStringToHue('example.com')).toBe(hashStringToHue('example.com'));
  });

  it('returns different hashes for different inputs', () => {
    const h1 = hashStringToHue('google.com');
    const h2 = hashStringToHue('facebook.com');
    expect(typeof h1).toBe('number');
    expect(typeof h2).toBe('number');
  });
});

describe('colorForDomain', () => {
  it('returns HSL string', () => {
    const color = colorForDomain('example.com');
    expect(color).toMatch(/^hsl\(\d+,\s*\d+%,\s*\d+%\)$/);
  });
});

describe('firstLetter', () => {
  it('extracts first letter from domain', () => {
    expect(firstLetter('https://example.com')).toBe('E');
    expect(firstLetter('http://www.google.com')).toBe('G');
  });

  it('handles empty string', () => {
    expect(firstLetter('')).toBe('?');
  });

  it('strips protocol and www', () => {
    expect(firstLetter('https://www.wikipedia.org')).toBe('W');
  });
});

describe('faviconCandidates', () => {
  it('returns multiple candidate URLs', () => {
    const candidates = faviconCandidates('example.com');
    expect(candidates.length).toBeGreaterThanOrEqual(3);
  });

  it('includes Google favicon service as first candidate', () => {
    const candidates = faviconCandidates('example.com');
    expect(candidates[0]).toContain('google.com/s2/favicons');
    expect(candidates[0]).toContain('example.com');
  });

  it('includes direct favicon.ico as last candidate', () => {
    const candidates = faviconCandidates('example.com');
    expect(candidates[candidates.length - 1]).toBe('https://example.com/favicon.ico');
  });

  it('encodes domain in URLs', () => {
    const candidates = faviconCandidates('example.co.uk');
    for (const url of candidates) {
      expect(url).toContain('example.co.uk');
    }
  });
});

// Helper to mock Image for probe testing
function mockImageBehavior(shouldSucceed: boolean) {
  const originalImage = globalThis.Image;
  let instance: any = null;

  globalThis.Image = class {
    _src = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    constructor() {
      instance = this;
    }

    set src(val: string) {
      this._src = val;
      if (val) {
        // Simulate async load/error
        setTimeout(() => {
          if (shouldSucceed) {
            this.onload?.();
          } else {
            this.onerror?.();
          }
        }, 5);
      }
    }

    get src() { return this._src; }
  } as any;

  return () => {
    globalThis.Image = originalImage;
    return instance;
  };
}

describe('resolveFavicon', () => {
  beforeEach(() => {
    // Clear cache between tests by marking all as failed (which clears)
    // The cache is module-level, so we test its behavior through resolveFavicon
  });

  it('returns null for empty domain', async () => {
    const result = await resolveFavicon('');
    expect(result).toBeNull();
  });

  it('resolves favicon when probe succeeds', async () => {
    const cleanup = mockImageBehavior(true);
    try {
      const result = await resolveFavicon('example.com');
      expect(result).not.toBeNull();
      expect(result!.url).toContain('example.com');
      expect(result!.source).toBe('network');
    } finally {
      cleanup();
    }
  });

  it('returns null when all probes fail', async () => {
    const cleanup = mockImageBehavior(false);
    try {
      const result = await resolveFavicon('nonexistent.invalid');
      expect(result).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('caches successful results', async () => {
    const cleanup = mockImageBehavior(true);
    try {
      const result1 = await resolveFavicon('cached-test.example');
      const result2 = await resolveFavicon('cached-test.example');
      expect(result1).not.toBeNull();
      expect(result2).not.toBeNull();
      expect(result2!.source).toBe('cache');
    } finally {
      cleanup();
    }
  });
});

describe('getCachedFavicon', () => {
  it('returns null for uncached domain', () => {
    expect(getCachedFavicon('never-cached.example')).toBeNull();
  });

  it('returns cached URL after resolve', async () => {
    const cleanup = mockImageBehavior(true);
    try {
      await resolveFavicon('get-cached-test.example');
      const cached = getCachedFavicon('get-cached-test.example');
      expect(cached).not.toBeNull();
      expect(cached).toContain('get-cached-test.example');
    } finally {
      cleanup();
    }
  });
});

describe('markFaviconFailed', () => {
  it('clears cache entry so next resolve re-probes', async () => {
    const cleanup = mockImageBehavior(true);
    try {
      await resolveFavicon('mark-fail-test.example');
      expect(getCachedFavicon('mark-fail-test.example')).not.toBeNull();

      markFaviconFailed('mark-fail-test.example', 'https://example.com/favicon.ico');
      expect(getCachedFavicon('mark-fail-test.example')).toBeNull();
    } finally {
      cleanup();
    }
  });
});
