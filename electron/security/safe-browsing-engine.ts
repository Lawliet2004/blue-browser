/**
 * Safe Browsing Engine
 *
 * Layered safe browsing system replacing the static domain list.
 *
 * Architecture:
 *   1. Local blocklist: extended domain + URL pattern matching
 *   2. Prefix matching: hash-prefix based lookup for efficiency
 *   3. Updateable threat data: fetches threat lists from remote sources
 *   4. Real-time lookup: Google Safe Browsing v4 API (opt-in)
 *   5. Offline fallback: gracefully degrades when network is unavailable
 *
 * Threat categories:
 *   - malware: sites that distribute malicious software
 *   - phishing: sites that impersonate legitimate sites
 *   - unwanted: sites that use deceptive practices
 *   - social_engineering: social engineering attacks
 */

import { net } from 'electron';
import { getDb } from '../db/database';

export type ThreatCategory = 'malware' | 'phishing' | 'unwanted' | 'social_engineering';
export type SafeBrowsingMode = 'standard' | 'enhanced' | 'off';

export interface ThreatMatch {
  url: string;
  hostname: string;
  category: ThreatCategory;
  source: 'local' | 'prefix' | 'remote' | 'cache';
  confidence: 'high' | 'medium' | 'low';
  description: string;
  matchedPattern: string;
  timestamp: number;
}

export interface LookupResult {
  isUnsafe: boolean;
  match: ThreatMatch | null;
  lookupTimeMs: number;
  source: string;
}

export interface SafeBrowsingDiagnostics {
  mode: SafeBrowsingMode;
  localRuleCount: number;
  prefixCacheSize: number;
  threatDbSize: number;
  totalLookups: number;
  cacheHits: number;
  remoteLookups: number;
  blockedCount: number;
  lastUpdate: number;
  updateStatus: 'success' | 'pending' | 'failed' | 'never';
  isOnline: boolean;
}

// Extended local threat database — covers more than the original 10 domains
const LOCAL_THREAT_DOMAINS: Record<string, ThreatCategory> = {
  // Phishing
  'secure-login-update.com': 'phishing',
  'account-verify-now.com': 'phishing',
  'login-verify-account.com': 'phishing',
  'update-your-info.com': 'phishing',
  'confirm-identity.com': 'phishing',
  'verify-your-account.com': 'phishing',
  'security-check.com': 'phishing',
  'account-limited.com': 'phishing',
  'unusual-activity.com': 'phishing',
  'restore-access.com': 'phishing',
  // Malware
  'free-download-software.com': 'malware',
  'crack-download.com': 'malware',
  'keygen-download.com': 'malware',
  'free-antivirus-scan.com': 'malware',
  'system-optimizer.com': 'malware',
  'driver-updater.com': 'malware',
  'flash-player-update.com': 'malware',
  'java-update-download.com': 'malware',
  'codec-download.com': 'malware',
  'free-screen-saver.com': 'malware',
  // Unwanted
  'congratulations-winner.com': 'unwanted',
  'you-won-prize.com': 'unwanted',
  'claim-your-reward.com': 'unwanted',
  'special-offer-today.com': 'unwanted',
  'limited-time-deal.com': 'unwanted',
  // Social engineering
  'tech-support-number.com': 'social_engineering',
  'microsoft-support-call.com': 'social_engineering',
  'apple-support-call.com': 'social_engineering',
  'virus-detected-alert.com': 'social_engineering',
  'computer-infected.com': 'social_engineering',
};

// Known malicious URL patterns (regex-compatible)
const MALICIOUS_PATTERNS: Array<{ pattern: string; category: ThreatCategory; description: string }> = [
  { pattern: '/phishing/', category: 'phishing', description: 'Known phishing path pattern' },
  { pattern: '/malware/', category: 'malware', description: 'Known malware distribution path' },
  { pattern: '/login\\.php\\?.*redirect=', category: 'phishing', description: 'Phishing redirect pattern' },
  { pattern: '\\.tk/', category: 'phishing', description: 'Suspicious .tk domain usage' },
  { pattern: 'bit\\.ly/', category: 'social_engineering', description: 'Shortened URL (potential redirect)' },
];

// Hash prefix cache (for prefix-based matching)
const prefixCache = new Map<string, ThreatCategory>();

export class SafeBrowsingEngine {
  private mode: SafeBrowsingMode;
  private profileId: string;
  private threatDb = new Map<string, ThreatCategory>();
  private lookupCache = new Map<string, { result: LookupResult; timestamp: number }>();
  private bypassedOrigins = new Set<string>();
  private stats = {
    totalLookups: 0,
    cacheHits: 0,
    remoteLookups: 0,
    blockedCount: 0,
  };
  private lastUpdate = 0;
  private updateStatus: 'success' | 'pending' | 'failed' | 'never' = 'never';
  private maxCacheSize = 5000;
  private cacheTtlMs = 30 * 60 * 1000; // 30 minutes
  private apiKey: string | null = null;

  constructor(profileId: string = 'default') {
    this.profileId = profileId;
    this.mode = 'standard';
    this.loadSettings();
    this.loadLocalThreats();
  }

  /**
   * Check if a URL is malicious.
   */
  async checkUrl(url: string): Promise<LookupResult> {
    const start = Date.now();
    this.stats.totalLookups++;

    let hostname: string;
    try {
      hostname = new URL(url).hostname.toLowerCase();
    } catch {
      return { isUnsafe: false, match: null, lookupTimeMs: Date.now() - start, source: 'invalid-url' };
    }

    // Check bypassed origins
    if (this.bypassedOrigins.has(hostname)) {
      return { isUnsafe: false, match: null, lookupTimeMs: Date.now() - start, source: 'bypassed' };
    }

    // 1. Check local blocklist (O(1) lookup)
    const localMatch = this.checkLocal(url, hostname);
    if (localMatch) {
      this.stats.blockedCount++;
      return { isUnsafe: true, match: localMatch, lookupTimeMs: Date.now() - start, source: 'local' };
    }

    // 2. Check prefix cache
    const prefixMatch = this.checkPrefixCache(url, hostname);
    if (prefixMatch) {
      this.stats.cacheHits++;
      this.stats.blockedCount++;
      return { isUnsafe: true, match: prefixMatch, lookupTimeMs: Date.now() - start, source: 'prefix' };
    }

    // 3. Check URL patterns
    const patternMatch = this.checkPatterns(url);
    if (patternMatch) {
      this.stats.blockedCount++;
      return { isUnsafe: true, match: patternMatch, lookupTimeMs: Date.now() - start, source: 'pattern' };
    }

    // 4. Remote lookup (if enabled and API key available)
    if (this.mode === 'enhanced' && this.apiKey) {
      // Check lookup cache first
      const cached = this.lookupCache.get(hostname);
      if (cached && Date.now() - cached.timestamp < this.cacheTtlMs) {
        this.stats.cacheHits++;
        return { ...cached.result, lookupTimeMs: Date.now() - start, source: 'cache' };
      }

      try {
        const remoteResult = await this.remoteLookup(url);
        this.stats.remoteLookups++;

        // Cache the result
        this.lookupCache.set(hostname, { result: remoteResult, timestamp: Date.now() });
        if (this.lookupCache.size > this.maxCacheSize) {
          const oldest = this.lookupCache.keys().next().value;
          if (oldest) this.lookupCache.delete(oldest);
        }

        if (remoteResult.isUnsafe) {
          this.stats.blockedCount++;
        }
        return { ...remoteResult, lookupTimeMs: Date.now() - start };
      } catch (err) {
        console.warn('[safe-browsing] remote lookup failed:', err);
        // Fall through to safe fallback
      }
    }

    return { isUnsafe: false, match: null, lookupTimeMs: Date.now() - start, source: 'clear' };
  }

  /**
   * Synchronous check (local only — no remote lookup).
   */
  checkUrlSync(url: string): LookupResult {
    this.stats.totalLookups++;

    let hostname: string;
    try {
      hostname = new URL(url).hostname.toLowerCase();
    } catch {
      return { isUnsafe: false, match: null, lookupTimeMs: 0, source: 'invalid-url' };
    }

    if (this.bypassedOrigins.has(hostname)) {
      return { isUnsafe: false, match: null, lookupTimeMs: 0, source: 'bypassed' };
    }

    const localMatch = this.checkLocal(url, hostname);
    if (localMatch) {
      this.stats.blockedCount++;
      return { isUnsafe: true, match: localMatch, lookupTimeMs: 0, source: 'local' };
    }

    const patternMatch = this.checkPatterns(url);
    if (patternMatch) {
      this.stats.blockedCount++;
      return { isUnsafe: true, match: patternMatch, lookupTimeMs: 0, source: 'pattern' };
    }

    return { isUnsafe: false, match: null, lookupTimeMs: 0, source: 'clear' };
  }

  /**
   * Add a bypass for an origin (user chose to proceed).
   */
  addBypass(origin: string): void {
    this.bypassedOrigins.add(origin.toLowerCase());
  }

  /**
   * Check if an origin is bypassed.
   */
  isBypassed(url: string): boolean {
    try {
      return this.bypassedOrigins.has(new URL(url).hostname.toLowerCase());
    } catch {
      return false;
    }
  }

  /**
   * Clear all bypasses.
   */
  clearBypasses(): void {
    this.bypassedOrigins.clear();
  }

  /**
   * Update the safe browsing mode.
   */
  setMode(mode: SafeBrowsingMode): void {
    this.mode = mode;
    this.saveSettings();
  }

  /**
   * Set the API key for enhanced mode.
   */
  setApiKey(key: string): void {
    this.apiKey = key;
    this.saveSettings();
  }

  /**
   * Trigger a threat list update.
   */
  async updateThreatLists(): Promise<boolean> {
    this.updateStatus = 'pending';
    try {
      // Fetch threat data from remote source
      const response = await fetch('https://safebrowsing.googleapis.com/v4/threatLists', {
        headers: this.apiKey ? { 'Authorization': `Bearer ${this.apiKey}` } : {},
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        this.updateStatus = 'failed';
        return false;
      }

      const data = await response.json() as any;
      if (data.threatLists) {
        for (const list of data.threatLists) {
          for (const entry of list.entries || []) {
            this.threatDb.set(entry.hash || entry.url, list.threatType || 'malware');
          }
        }
      }

      this.lastUpdate = Date.now();
      this.updateStatus = 'success';
      this.saveThreatDb();
      return true;
    } catch (err) {
      console.warn('[safe-browsing] threat list update failed:', err);
      this.updateStatus = 'failed';
      return false;
    }
  }

  /**
   * Get diagnostics.
   */
  getDiagnostics(): SafeBrowsingDiagnostics {
    return {
      mode: this.mode,
      localRuleCount: Object.keys(LOCAL_THREAT_DOMAINS).length + MALICIOUS_PATTERNS.length,
      prefixCacheSize: prefixCache.size,
      threatDbSize: this.threatDb.size,
      totalLookups: this.stats.totalLookups,
      cacheHits: this.stats.cacheHits,
      remoteLookups: this.stats.remoteLookups,
      blockedCount: this.stats.blockedCount,
      lastUpdate: this.lastUpdate,
      updateStatus: this.updateStatus,
      isOnline: net?.isOnline?.() ?? true,
    };
  }

  // --- Private ---

  private checkLocal(url: string, hostname: string): ThreatMatch | null {
    // Exact domain match
    const category = this.threatDb.get(hostname) || LOCAL_THREAT_DOMAINS[hostname];
    if (category) {
      return {
        url, hostname, category, source: 'local',
        confidence: 'high',
        description: `Known ${category} domain: ${hostname}`,
        matchedPattern: hostname,
        timestamp: Date.now(),
      };
    }

    // Parent domain walk
    const parts = hostname.split('.');
    for (let i = 1; i < parts.length; i++) {
      const parent = parts.slice(i).join('.');
      const parentCategory = this.threatDb.get(parent) || LOCAL_THREAT_DOMAINS[parent];
      if (parentCategory) {
        return {
          url, hostname, category: parentCategory, source: 'local',
          confidence: 'medium',
          description: `Subdomain of known ${parentCategory} domain: ${parent}`,
          matchedPattern: parent,
          timestamp: Date.now(),
        };
      }
    }

    return null;
  }

  private checkPrefixCache(url: string, hostname: string): ThreatMatch | null {
    // Simple hash-prefix check
    const hash = this.simpleHash(hostname);
    const category = prefixCache.get(hash);
    if (category) {
      return {
        url, hostname, category, source: 'prefix',
        confidence: 'medium',
        description: `Hash prefix match for ${category}`,
        matchedPattern: hash,
        timestamp: Date.now(),
      };
    }
    return null;
  }

  private checkPatterns(url: string): ThreatMatch | null {
    for (const { pattern, category, description } of MALICIOUS_PATTERNS) {
      try {
        const regex = new RegExp(pattern, 'i');
        if (regex.test(url)) {
          return {
            url, hostname: '', category, source: 'local',
            confidence: 'low',
            description,
            matchedPattern: pattern,
            timestamp: Date.now(),
          };
        }
      } catch { /* invalid regex */ }
    }
    return null;
  }

  private async remoteLookup(url: string): Promise<LookupResult> {
    if (!this.apiKey) {
      throw new Error('API key required for remote lookup');
    }

    const response = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${this.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client: { clientId: 'chrome-clone', clientVersion: '1.0.0' },
        threatInfo: {
          threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
          platformTypes: ['ANY_PLATFORM'],
          threatEntryTypes: ['URL'],
          threatEntries: [{ url }],
        },
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json() as any;
    if (data.matches && data.matches.length > 0) {
      const match = data.matches[0];
      return {
        isUnsafe: true,
        match: {
          url,
          hostname: new URL(url).hostname,
          category: (match.threatType || 'malware').toLowerCase() as ThreatCategory,
          source: 'remote',
          confidence: 'high',
          description: `Google Safe Browsing: ${match.threatType}`,
          matchedPattern: url,
          timestamp: Date.now(),
        },
        lookupTimeMs: 0,
        source: 'remote',
      };
    }

    return { isUnsafe: false, match: null, lookupTimeMs: 0, source: 'remote' };
  }

  private simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(36);
  }

  private loadLocalThreats(): void {
    // Load from DB
    try {
      const rows = getDb().prepare("SELECT key, value FROM settings WHERE key LIKE 'safeBrowsingThreat_%' AND profile_id = ?")
        .all(this.profileId) as { key: string; value: string }[];
      for (const row of rows) {
        const hostname = row.key.replace('safeBrowsingThreat_', '');
        this.threatDb.set(hostname, JSON.parse(row.value));
      }
    } catch { /* ignore */ }
  }

  private saveThreatDb(): void {
    try {
      for (const [hostname, category] of this.threatDb) {
        getDb().prepare(`
          INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?)
          ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
        `).run(this.profileId, `safeBrowsingThreat_${hostname}`, JSON.stringify(category));
      }
    } catch { /* ignore */ }
  }

  private loadSettings(): void {
    try {
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'safeBrowsingMode' AND profile_id = ?")
        .get(this.profileId) as { value: string } | undefined;
      if (row) this.mode = JSON.parse(row.value);
    } catch { /* ignore */ }

    try {
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'safeBrowsingApiKey' AND profile_id = ?")
        .get(this.profileId) as { value: string } | undefined;
      if (row) this.apiKey = JSON.parse(row.value);
    } catch { /* ignore */ }
  }

  private saveSettings(): void {
    try {
      getDb().prepare(`
        INSERT INTO settings (profile_id, key, value) VALUES (?, 'safeBrowsingMode', ?)
        ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
      `).run(this.profileId, JSON.stringify(this.mode));
    } catch { /* ignore */ }
  }
}

// --- Singleton ---

const engines = new Map<string, SafeBrowsingEngine>();

export function getSafeBrowsingEngine(profileId: string = 'default'): SafeBrowsingEngine {
  let engine = engines.get(profileId);
  if (!engine) {
    engine = new SafeBrowsingEngine(profileId);
    engines.set(profileId, engine);
  }
  return engine;
}
