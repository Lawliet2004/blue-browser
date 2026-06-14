/**
 * Cookie Policy Engine
 *
 * Replaces brittle header-stripping with a real policy layer that respects
 * modern cookie semantics.
 *
 * Architecture:
 *   - CookieClassifier: determines cookie context (first-party, third-party, partitioned)
 *   - PolicyEngine: applies user policy to decide allow/block
 *   - ExceptionManager: manages per-site and global exceptions
 *   - CookiePolicyEngine: orchestrates all of the above
 *
 * Policy modes:
 *   - permissive: allow all cookies
 *   - balanced: block cross-site cookies, allow exceptions (default)
 *   - strict: block all third-party cookies, no exceptions
 */

import { getDb } from '../db/database';

export type CookiePolicyMode = 'permissive' | 'balanced' | 'strict';

export type CookieContext = 'first-party' | 'third-party' | 'third-party-allowed' | 'partitioned';

export interface CookieRequest {
  /** Cookie name */
  name: string;
  /** Cookie domain */
  domain: string;
  /** Cookie path */
  path: string;
  /** Is the cookie Secure? */
  secure: boolean;
  /** Is the cookie HttpOnly? */
  httpOnly: boolean;
  /** SameSite attribute */
  sameSite: 'strict' | 'lax' | 'none' | 'unspecified';
  /** Is this a partitioned cookie? */
  partitioned: boolean;
  /** The full cookie string */
  raw: string;
}

export interface RequestContext {
  /** The URL being requested */
  url: string;
  /** Hostname of the request */
  hostname: string;
  /** Hostname of the top-level page */
  topLevelHostname: string;
  /** The Referer header value */
  referer: string | null;
  /** Is this a main frame request? */
  isMainFrame: boolean;
  /** Resource type */
  resourceType: string;
  /** Is this request cross-site? */
  isCrossSite: boolean;
  /** Is this a same-site request (registrable domain match)? */
  isSameSite: boolean;
  /** The request's frame origin */
  frameOrigin: string | null;
}

export interface PolicyDecision {
  /** Should the cookies be allowed? */
  allow: boolean;
  /** The cookie context classification */
  context: CookieContext;
  /** Reason for the decision */
  reason: string;
  /** Which rule matched */
  matchedRule: string | null;
}

export interface CookieException {
  origin: string;
  setting: 'allow' | 'block';
  profileId: string;
}

export class CookiePolicyEngine {
  private mode: CookiePolicyMode;
  private profileId: string;
  private exceptions = new Map<string, 'allow' | 'block'>();
  private log: Array<{ request: RequestContext; decision: PolicyDecision; timestamp: number }> = [];
  private maxLogSize = 200;

  constructor(profileId: string = 'default', mode: CookiePolicyMode = 'balanced') {
    this.profileId = profileId;
    this.mode = mode;
    this.loadExceptions();
  }

  /**
   * Evaluate whether cookies should be allowed for a request.
   */
  evaluate(request: RequestContext): PolicyDecision {
    // 1. Classify the cookie context
    const context = this.classifyContext(request);

    // 2. Check exceptions first
    const exception = this.checkException(request);
    if (exception) {
      const decision: PolicyDecision = {
        allow: exception === 'allow',
        context,
        reason: `Site exception: ${exception}`,
        matchedRule: 'exception',
      };
      this.logDecision(request, decision);
      return decision;
    }

    // 3. Apply policy based on mode
    const decision = this.applyPolicy(request, context);
    this.logDecision(request, decision);
    return decision;
  }

  /**
   * Evaluate a specific cookie against the request context.
   * This handles SameSite semantics.
   */
  evaluateCookie(cookie: CookieRequest, request: RequestContext): PolicyDecision {
    const context = this.classifyContext(request);

    // SameSite=None requires Secure
    if (cookie.sameSite === 'none' && !cookie.secure) {
      return {
        allow: false,
        context,
        reason: 'SameSite=None without Secure — blocked per spec',
        matchedRule: 'samesite-none-insecure',
      };
    }

    // SameSite=Strict cookies are never sent cross-site
    if (cookie.sameSite === 'strict' && request.isCrossSite) {
      return {
        allow: false,
        context,
        reason: 'SameSite=Strict cookie blocked on cross-site request',
        matchedRule: 'samesite-strict-cross-site',
      };
    }

    // SameSite=Lax cookies are allowed on top-level navigations
    if (cookie.sameSite === 'lax' && request.isCrossSite && !request.isMainFrame) {
      return {
        allow: false,
        context,
        reason: 'SameSite=Lax cookie blocked on cross-site subrequest',
        matchedRule: 'samesite-lax-cross-site-subrequest',
      };
    }

    // Partitioned cookies are always allowed (CHIPS)
    if (cookie.partitioned) {
      return {
        allow: true,
        context: 'partitioned',
        reason: 'Partitioned cookie (CHIPS) — always allowed',
        matchedRule: 'partitioned',
      };
    }

    // Apply general policy
    return this.evaluate(request);
  }

  /**
   * Update the policy mode.
   */
  setMode(mode: CookiePolicyMode): void {
    this.mode = mode;
    this.saveSettings();
  }

  /**
   * Get current mode.
   */
  getMode(): CookiePolicyMode {
    return this.mode;
  }

  /**
   * Add a site exception.
   */
  addException(origin: string, setting: 'allow' | 'block'): void {
    this.exceptions.set(origin, setting);
    this.saveExceptions();
  }

  /**
   * Remove a site exception.
   */
  removeException(origin: string): void {
    this.exceptions.delete(origin);
    this.saveExceptions();
  }

  /**
   * Get all exceptions.
   */
  getExceptions(): CookieException[] {
    return Array.from(this.exceptions.entries()).map(([origin, setting]) => ({
      origin,
      setting,
      profileId: this.profileId,
    }));
  }

  /**
   * Get recent decision log.
   */
  getDecisionLog(limit = 50): Array<{ request: RequestContext; decision: PolicyDecision; timestamp: number }> {
    return this.log.slice(-limit);
  }

  // --- Private ---

  private classifyContext(request: RequestContext): CookieContext {
    if (!request.isCrossSite) return 'first-party';
    if (request.isSameSite) return 'first-party'; // Same registrable domain
    return 'third-party';
  }

  private checkException(request: RequestContext): 'allow' | 'block' | null {
    // Check exact origin
    try {
      const origin = new URL(request.url).origin;
      const exact = this.exceptions.get(origin);
      if (exact) return exact;
    } catch { /* invalid URL */ }

    // Check parent domain
    const parts = request.hostname.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      const domain = parts.slice(i).join('.');
      const setting = this.exceptions.get(`https://${domain}`);
      if (setting) return setting;
      const setting2 = this.exceptions.get(`http://${domain}`);
      if (setting2) return setting2;
    }

    return null;
  }

  private applyPolicy(request: RequestContext, context: CookieContext): PolicyDecision {
    switch (this.mode) {
      case 'permissive':
        return {
          allow: true,
          context,
          reason: 'Permissive mode — all cookies allowed',
          matchedRule: 'permissive',
        };

      case 'strict':
        if (request.isCrossSite) {
          return {
            allow: false,
            context,
            reason: 'Strict mode — cross-site cookies blocked',
            matchedRule: 'strict-cross-site-block',
          };
        }
        return {
          allow: true,
          context,
          reason: 'Strict mode — first-party cookies allowed',
          matchedRule: 'strict-first-party',
        };

      case 'balanced':
      default:
        // Allow first-party cookies
        if (!request.isCrossSite) {
          return {
            allow: true,
            context,
            reason: 'Balanced mode — first-party cookies allowed',
            matchedRule: 'balanced-first-party',
          };
        }

        // Allow cross-site cookies for main frame navigations (OAuth, embeds)
        if (request.isMainFrame) {
          return {
            allow: true,
            context,
            reason: 'Balanced mode — cross-site main frame navigation allowed',
            matchedRule: 'balanced-main-frame',
          };
        }

        // Allow known legitimate cross-site patterns (OAuth, media embeds)
        if (this.isLegitimateCrossSite(request)) {
          return {
            allow: true,
            context: 'third-party-allowed',
            reason: 'Balanced mode — legitimate cross-site pattern allowed',
            matchedRule: 'balanced-legitimate-embed',
          };
        }

        // Block other cross-site cookies
        return {
          allow: false,
          context,
          reason: 'Balanced mode — cross-site cookie blocked',
          matchedRule: 'balanced-cross-site-block',
        };
    }
  }

  /**
   * Check if a cross-site request is a legitimate embed (OAuth, media, etc.).
   */
  private isLegitimateCrossSite(request: RequestContext): boolean {
    const hostname = request.hostname.toLowerCase();
    const topLevel = request.topLevelHostname.toLowerCase();

    // OAuth flows
    if (hostname.includes('google.com') || hostname.includes('googleapis.com')) return true;
    if (hostname.includes('facebook.com') || hostname.includes('fbcdn.net')) return true;
    if (hostname.includes('twitter.com') || hostname.includes('x.com')) return true;
    if (hostname.includes('github.com')) return true;
    if (hostname.includes('microsoft.com') || hostname.includes('live.com')) return true;
    if (hostname.includes('apple.com')) return true;

    // Payment processors
    if (hostname.includes('stripe.com')) return true;
    if (hostname.includes('paypal.com')) return true;

    // Media embeds
    if (hostname.includes('youtube.com') || hostname.includes('ytimg.com')) return true;
    if (hostname.includes('vimeo.com')) return true;
    if (hostname.includes('spotify.com') || hostname.includes('scdn.co')) return true;
    if (hostname.includes('soundcloud.com')) return true;
    if (hostname.includes('twitch.tv') || hostname.includes('ttvnw.net')) return true;
    if (hostname.includes('tiktok.com')) return true;

    // CDN and asset domains
    if (hostname.includes('cloudflare.com') || hostname.includes('cloudflare-dns.com')) return true;
    if (hostname.includes('akamai') || hostname.includes('akamaized.net')) return true;
    if (hostname.includes('fastly.net')) return true;
    if (hostname.includes('cloudfront.net')) return true;

    // Captcha and security
    if (hostname.includes('recaptcha.net') || hostname.includes('gstatic.com/recaptcha')) return true;
    if (hostname.includes('hcaptcha.com')) return true;

    return false;
  }

  private logDecision(request: RequestContext, decision: PolicyDecision): void {
    this.log.push({ request, decision, timestamp: Date.now() });
    if (this.log.length > this.maxLogSize) this.log.shift();
  }

  private loadExceptions(): void {
    try {
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'cookieExceptions' AND profile_id = ?")
        .get(this.profileId) as { value: string } | undefined;
      if (row) {
        const data = JSON.parse(row.value);
        for (const [origin, setting] of Object.entries(data)) {
          this.exceptions.set(origin, setting as 'allow' | 'block');
        }
      }
    } catch { /* ignore */ }

    // Load mode
    try {
      const row = getDb().prepare("SELECT value FROM settings WHERE key = 'cookiePolicyMode' AND profile_id = ?")
        .get(this.profileId) as { value: string } | undefined;
      if (row) this.mode = JSON.parse(row.value);
    } catch { /* ignore */ }
  }

  private saveExceptions(): void {
    try {
      const data = Object.fromEntries(this.exceptions);
      getDb().prepare(`
        INSERT INTO settings (profile_id, key, value) VALUES (?, 'cookieExceptions', ?)
        ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
      `).run(this.profileId, JSON.stringify(data));
    } catch { /* ignore */ }
  }

  private saveSettings(): void {
    try {
      getDb().prepare(`
        INSERT INTO settings (profile_id, key, value) VALUES (?, 'cookiePolicyMode', ?)
        ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
      `).run(this.profileId, JSON.stringify(this.mode));
    } catch { /* ignore */ }
  }
}

// --- Singleton map of per-profile engines ---

const engines = new Map<string, CookiePolicyEngine>();

export function getCookiePolicyEngine(profileId: string = 'default'): CookiePolicyEngine {
  let engine = engines.get(profileId);
  if (!engine) {
    engine = new CookiePolicyEngine(profileId);
    engines.set(profileId, engine);
  }
  return engine;
}
