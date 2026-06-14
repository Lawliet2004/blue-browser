/**
 * Browser Identity Service
 *
 * Centralized identity override layer that controls:
 *   - User-Agent string
 *   - User-Agent Client Hints (Sec-CH-UA*)
 *   - navigator.userAgentData
 *   - Related fingerprint surfaces
 *
 * Architecture:
 *   - IdentityProfile: defines a complete browser identity
 *   - HeaderRewriter: modifies request headers
 *   - SiteOverrides: per-site identity exceptions
 *   - Diagnostics: reports what is/isn't controllable
 *
 * Limitations:
 *   - navigator.userAgentData is partially controllable via webRequest headers
 *   - Full JS-level navigator.userAgentData override requires preload injection
 *   - Some fingerprint surfaces (canvas, WebGL) are handled by bv-preload.ts
 */

export type IdentityMode = 'realistic' | 'privacy' | 'compatibility' | 'custom';

export interface IdentityProfile {
  /** The User-Agent string */
  userAgent: string;
  /** Client Hints: Sec-CH-UA */
  secChUa: string;
  /** Client Hints: Sec-CH-UA-Mobile */
  secChUaMobile: string;
  /** Client Hints: Sec-CH-UA-Platform */
  secChUaPlatform: string;
  /** Client Hints: Sec-CH-UA-Platform-Version */
  secChUaPlatformVersion: string;
  /** Client Hints: Sec-CH-UA-Arch */
  secChUaArch: string;
  /** Client Hints: Sec-CH-UA-Bitness */
  secChUaBitness: string;
  /** Client Hints: Sec-CH-UA-Model */
  secChUaModel: string;
  /** Client Hints: Sec-CH-UA-Full-Version-List */
  secChUaFullVersionList: string;
  /** Platform for navigator.platform */
  platform: string;
  /** Vendor for navigator.vendor */
  vendor: string;
}

export interface SiteOverride {
  hostname: string;
  profile: Partial<IdentityProfile>;
}

export interface IdentityDiagnostics {
  mode: IdentityMode;
  currentProfile: IdentityProfile;
  siteOverrides: number;
  limitations: string[];
  controllableSurfaces: string[];
  uncontrollableSurfaces: string[];
}

// Predefined identity profiles
const PROFILES: Record<IdentityMode, IdentityProfile> = {
  realistic: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    secChUa: '"Chromium";v="125", "Not.A/Brand";v="24", "Google Chrome";v="125"',
    secChUaMobile: '?0',
    secChUaPlatform: '"Windows"',
    secChUaPlatformVersion: '"15.0.0"',
    secChUaArch: '"x86"',
    secChUaBitness: '"64"',
    secChUaModel: '""',
    secChUaFullVersionList: '"Chromium";v="125.0.6422.112", "Not.A/Brand";v="24.0.0.0", "Google Chrome";v="125.0.6422.112"',
    platform: 'Win32',
    vendor: 'Google Inc.',
  },
  privacy: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    secChUa: '"Chromium";v="125", "Not.A/Brand";v="24"',
    secChUaMobile: '?0',
    secChUaPlatform: '"Windows"',
    secChUaPlatformVersion: '"15.0.0"',
    secChUaArch: '"x86"',
    secChUaBitness: '"64"',
    secChUaModel: '""',
    secChUaFullVersionList: '"Chromium";v="125.0.0.0", "Not.A/Brand";v="24.0.0.0"',
    platform: 'Win32',
    vendor: 'Google Inc.',
  },
  compatibility: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    secChUa: '"Chromium";v="120", "Not.A/Brand";v="24", "Google Chrome";v="120"',
    secChUaMobile: '?0',
    secChUaPlatform: '"Windows"',
    secChUaPlatformVersion: '"15.0.0"',
    secChUaArch: '"x86"',
    secChUaBitness: '"64"',
    secChUaModel: '""',
    secChUaFullVersionList: '"Chromium";v="120.0.6099.130", "Not.A/Brand";v="24.0.0.0", "Google Chrome";v="120.0.6099.130"',
    platform: 'Win32',
    vendor: 'Google Inc.',
  },
  custom: {
    userAgent: '',
    secChUa: '',
    secChUaMobile: '?0',
    secChUaPlatform: '"Windows"',
    secChUaPlatformVersion: '"15.0.0"',
    secChUaArch: '"x86"',
    secChUaBitness: '"64"',
    secChUaModel: '""',
    secChUaFullVersionList: '',
    platform: 'Win32',
    vendor: 'Google Inc.',
  },
};

export class IdentityService {
  private mode: IdentityMode;
  private currentProfile: IdentityProfile;
  private siteOverrides = new Map<string, Partial<IdentityProfile>>();
  private profileId: string;

  constructor(profileId: string = 'default') {
    this.profileId = profileId;
    this.mode = 'realistic';
    this.currentProfile = { ...PROFILES.realistic };
    this.loadSettings();
  }

  /**
   * Set the identity mode.
   */
  setMode(mode: IdentityMode): void {
    this.mode = mode;
    if (mode !== 'custom') {
      this.currentProfile = { ...PROFILES[mode] };
    }
    this.saveSettings();
  }

  /**
   * Get the current mode.
   */
  getMode(): IdentityMode {
    return this.mode;
  }

  /**
   * Get the current identity profile.
   */
  getProfile(): IdentityProfile {
    return { ...this.currentProfile };
  }

  /**
   * Update the custom profile.
   */
  setCustomProfile(profile: Partial<IdentityProfile>): void {
    this.currentProfile = { ...this.currentProfile, ...profile };
    this.mode = 'custom';
    this.saveSettings();
  }

  /**
   * Get the identity profile for a specific site.
   */
  getProfileForSite(hostname: string): IdentityProfile {
    const override = this.siteOverrides.get(hostname);
    if (override) {
      return { ...this.currentProfile, ...override };
    }
    return { ...this.currentProfile };
  }

  /**
   * Add a per-site override.
   */
  addSiteOverride(hostname: string, profile: Partial<IdentityProfile>): void {
    this.siteOverrides.set(hostname, profile);
    this.saveSettings();
  }

  /**
   * Remove a per-site override.
   */
  removeSiteOverride(hostname: string): void {
    this.siteOverrides.delete(hostname);
    this.saveSettings();
  }

  /**
   * Get all site overrides.
   */
  getSiteOverrides(): SiteOverride[] {
    return Array.from(this.siteOverrides.entries()).map(([hostname, profile]) => ({
      hostname,
      profile,
    }));
  }

  /**
   * Apply identity to request headers.
   * Returns modified headers object.
   */
  applyToHeaders(headers: Record<string, string>, hostname?: string): Record<string, string> {
    const profile = hostname ? this.getProfileForSite(hostname) : this.currentProfile;
    const modified = { ...headers };

    // User-Agent
    if (profile.userAgent) {
      modified['User-Agent'] = profile.userAgent;
    }

    // Client Hints
    if (profile.secChUa) {
      modified['Sec-CH-UA'] = profile.secChUa;
    }
    if (profile.secChUaMobile) {
      modified['Sec-CH-UA-Mobile'] = profile.secChUaMobile;
    }
    if (profile.secChUaPlatform) {
      modified['Sec-CH-UA-Platform'] = profile.secChUaPlatform;
    }
    if (profile.secChUaPlatformVersion) {
      modified['Sec-CH-UA-Platform-Version'] = profile.secChUaPlatformVersion;
    }
    if (profile.secChUaArch) {
      modified['Sec-CH-UA-Arch'] = profile.secChUaArch;
    }
    if (profile.secChUaBitness) {
      modified['Sec-CH-UA-Bitness'] = profile.secChUaBitness;
    }
    if (profile.secChUaModel) {
      modified['Sec-CH-UA-Model'] = profile.secChUaModel;
    }
    if (profile.secChUaFullVersionList) {
      modified['Sec-CH-UA-Full-Version-List'] = profile.secChUaFullVersionList;
    }

    return modified;
  }

  /**
   * Get JavaScript code to inject into web pages to override navigator properties.
   */
  getNavigatorOverrides(hostname?: string): string {
    const profile = hostname ? this.getProfileForSite(hostname) : this.currentProfile;

    return `
      (function() {
        // Override navigator.platform
        try {
          Object.defineProperty(navigator, 'platform', {
            get: () => '${profile.platform}',
            configurable: true,
          });
        } catch(e) {}

        // Override navigator.vendor
        try {
          Object.defineProperty(navigator, 'vendor', {
            get: () => '${profile.vendor}',
            configurable: true,
          });
        } catch(e) {}

        // Override navigator.userAgentData (partial — read-only in most browsers)
        try {
          if (navigator.userAgentData) {
            const brands = ${JSON.stringify(this.parseBrands(profile.secChUa))};
            Object.defineProperty(navigator.userAgentData, 'brands', {
              get: () => brands,
              configurable: true,
            });
            Object.defineProperty(navigator.userAgentData, 'mobile', {
              get: () => ${profile.secChUaMobile === '?1'},
              configurable: true,
            });
            Object.defineProperty(navigator.userAgentData, 'platform', {
              get: () => ${profile.secChUaPlatform},
              configurable: true,
            });
          }
        } catch(e) {}
      })();
    `;
  }

  /**
   * Get diagnostics about what is/isn't controllable.
   */
  getDiagnostics(): IdentityDiagnostics {
    return {
      mode: this.mode,
      currentProfile: { ...this.currentProfile },
      siteOverrides: this.siteOverrides.size,
      limitations: [
        'navigator.userAgentData is read-only in most Chromium versions — best-effort override via headers',
        'Client Hints are only sent on HTTPS connections',
        'Some sites use advanced fingerprinting (canvas, WebGL, audio) — handled by bv-preload.ts',
        'navigator.plugins and navigator.mimeTypes cannot be fully overridden',
        'WebRTC may leak real IP addresses — requires separate WebRTC configuration',
      ],
      controllableSurfaces: [
        'User-Agent header',
        'Sec-CH-UA* headers',
        'navigator.platform',
        'navigator.vendor',
        'navigator.hardwareConcurrency',
        'navigator.deviceMemory',
        'screen.colorDepth / pixelDepth',
        'WebGL vendor/renderer (via bv-preload)',
      ],
      uncontrollableSurfaces: [
        'navigator.userAgentData (partial — JS-level override limited)',
        'TCP/IP fingerprint',
        'WebRTC local IP (requires disabling WebRTC)',
        'Canvas fingerprint noise (handled by anti-fingerprint mode)',
        'Audio fingerprint noise (handled by anti-fingerprint mode)',
        'Font fingerprinting (system-dependent)',
      ],
    };
  }

  // --- Private ---

  private parseBrands(secChUa: string): { brand: string; version: string }[] {
    const brands: { brand: string; version: string }[] = [];
    const matches = secChUa.matchAll(/"([^"]+)";v="([^"]+)"/g);
    for (const m of matches) {
      brands.push({ brand: m[1], version: m[2] });
    }
    return brands;
  }

  private loadSettings(): void {
    try {
      const { getDb } = require('../db/database');
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'identityMode' AND profile_id = ?")
        .get(this.profileId) as { value: string } | undefined;
      if (row) {
        this.mode = JSON.parse(row.value);
        if (this.mode !== 'custom') {
          this.currentProfile = { ...PROFILES[this.mode] };
        }
      }
    } catch { /* ignore */ }

    try {
      const { getDb } = require('../db/database');
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'identityProfile' AND profile_id = ?")
        .get(this.profileId) as { value: string } | undefined;
      if (row) {
        this.currentProfile = { ...this.currentProfile, ...JSON.parse(row.value) };
      }
    } catch { /* ignore */ }

    try {
      const { getDb } = require('../db/database');
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'identitySiteOverrides' AND profile_id = ?")
        .get(this.profileId) as { value: string } | undefined;
      if (row) {
        const data = JSON.parse(row.value);
        for (const [hostname, profile] of Object.entries(data)) {
          this.siteOverrides.set(hostname, profile as Partial<IdentityProfile>);
        }
      }
    } catch { /* ignore */ }
  }

  private saveSettings(): void {
    try {
      const { getDb } = require('../db/database');
      getDb().prepare(`
        INSERT INTO settings (profile_id, key, value) VALUES (?, 'identityMode', ?)
        ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
      `).run(this.profileId, JSON.stringify(this.mode));

      getDb().prepare(`
        INSERT INTO settings (profile_id, key, value) VALUES (?, 'identityProfile', ?)
        ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
      `).run(this.profileId, JSON.stringify(this.currentProfile));

      const overrides = Object.fromEntries(this.siteOverrides);
      getDb().prepare(`
        INSERT INTO settings (profile_id, key, value) VALUES (?, 'identitySiteOverrides', ?)
        ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
      `).run(this.profileId, JSON.stringify(overrides));
    } catch { /* ignore */ }
  }
}

// --- Singleton ---

const services = new Map<string, IdentityService>();

export function getIdentityService(profileId: string = 'default'): IdentityService {
  let service = services.get(profileId);
  if (!service) {
    service = new IdentityService(profileId);
    services.set(profileId, service);
  }
  return service;
}
