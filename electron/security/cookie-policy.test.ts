import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CookiePolicyEngine } from './cookie-policy';

vi.mock('../db/database', () => ({
  getDb: vi.fn().mockReturnValue({
    prepare: vi.fn().mockReturnValue({
      get: vi.fn(),
      run: vi.fn(),
    }),
  }),
}));

describe('CookiePolicyEngine', () => {
  let engine: CookiePolicyEngine;

  beforeEach(() => {
    engine = new CookiePolicyEngine('test', 'balanced');
  });

  describe('balanced mode', () => {
    it('allows first-party cookies', () => {
      const decision = engine.evaluate({
        url: 'https://example.com/page',
        hostname: 'example.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/other',
        isMainFrame: false,
        resourceType: 'script',
        isCrossSite: false,
        isSameSite: true,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(true);
    });

    it('blocks cross-site subresource cookies', () => {
      const decision = engine.evaluate({
        url: 'https://tracker.com/pixel',
        hostname: 'tracker.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'image',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(false);
    });

    it('allows cross-site main frame navigations', () => {
      const decision = engine.evaluate({
        url: 'https://other.com/page',
        hostname: 'other.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/link',
        isMainFrame: true,
        resourceType: 'mainFrame',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(true);
    });

    it('allows legitimate cross-site embeds (YouTube)', () => {
      const decision = engine.evaluate({
        url: 'https://www.youtube.com/embed/abc',
        hostname: 'www.youtube.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'subFrame',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(true);
    });

    it('allows legitimate cross-site embeds (Google)', () => {
      const decision = engine.evaluate({
        url: 'https://accounts.google.com/o/oauth2/auth',
        hostname: 'accounts.google.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'subFrame',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(true);
    });

    it('allows legitimate cross-site embeds (Stripe)', () => {
      const decision = engine.evaluate({
        url: 'https://js.stripe.com/v3/',
        hostname: 'js.stripe.com',
        topLevelHostname: 'shop.example.com',
        referer: 'https://shop.example.com/checkout',
        isMainFrame: false,
        resourceType: 'script',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://shop.example.com',
      });
      expect(decision.allow).toBe(true);
    });
  });

  describe('strict mode', () => {
    beforeEach(() => {
      engine.setMode('strict');
    });

    it('allows first-party cookies', () => {
      const decision = engine.evaluate({
        url: 'https://example.com/page',
        hostname: 'example.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/other',
        isMainFrame: false,
        resourceType: 'script',
        isCrossSite: false,
        isSameSite: true,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(true);
    });

    it('blocks all cross-site cookies', () => {
      const decision = engine.evaluate({
        url: 'https://youtube.com/embed/abc',
        hostname: 'youtube.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'subFrame',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(false);
    });
  });

  describe('permissive mode', () => {
    beforeEach(() => {
      engine.setMode('permissive');
    });

    it('allows all cookies', () => {
      const decision = engine.evaluate({
        url: 'https://tracker.com/pixel',
        hostname: 'tracker.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'image',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(true);
    });
  });

  describe('exceptions', () => {
    it('respects site allowlist exceptions', () => {
      engine.addException('https://tracker.com', 'allow');
      const decision = engine.evaluate({
        url: 'https://tracker.com/pixel',
        hostname: 'tracker.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'image',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(true);
    });

    it('respects site blocklist exceptions', () => {
      engine.addException('https://youtube.com', 'block');
      const decision = engine.evaluate({
        url: 'https://youtube.com/embed/abc',
        hostname: 'youtube.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'subFrame',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(false);
    });

    it('removes exceptions correctly', () => {
      engine.addException('https://tracker.com', 'allow');
      engine.removeException('https://tracker.com');
      const decision = engine.evaluate({
        url: 'https://tracker.com/pixel',
        hostname: 'tracker.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/page',
        isMainFrame: false,
        resourceType: 'image',
        isCrossSite: true,
        isSameSite: false,
        frameOrigin: 'https://example.com',
      });
      expect(decision.allow).toBe(false); // blocked by balanced mode
    });
  });

  describe('SameSite semantics', () => {
    it('blocks SameSite=None cookies without Secure', () => {
      const decision = engine.evaluateCookie(
        {
          name: 'test',
          domain: '.tracker.com',
          path: '/',
          secure: false,
          httpOnly: false,
          sameSite: 'none',
          partitioned: false,
          raw: 'test=value',
        },
        {
          url: 'https://tracker.com/pixel',
          hostname: 'tracker.com',
          topLevelHostname: 'example.com',
          referer: 'https://example.com/page',
          isMainFrame: false,
          resourceType: 'image',
          isCrossSite: true,
          isSameSite: false,
          frameOrigin: 'https://example.com',
        },
      );
      expect(decision.allow).toBe(false);
      expect(decision.reason).toContain('SameSite=None without Secure');
    });

    it('allows SameSite=None cookies with Secure', () => {
      const decision = engine.evaluateCookie(
        {
          name: 'test',
          domain: '.tracker.com',
          path: '/',
          secure: true,
          httpOnly: false,
          sameSite: 'none',
          partitioned: false,
          raw: 'test=value; Secure; SameSite=None',
        },
        {
          url: 'https://tracker.com/pixel',
          hostname: 'tracker.com',
          topLevelHostname: 'example.com',
          referer: 'https://example.com/page',
          isMainFrame: false,
          resourceType: 'image',
          isCrossSite: true,
          isSameSite: false,
          frameOrigin: 'https://example.com',
        },
      );
      // Will be blocked by balanced mode (cross-site), but SameSite check passes
      expect(decision.matchedRule).not.toBe('samesite-none-insecure');
    });

    it('always allows partitioned cookies', () => {
      const decision = engine.evaluateCookie(
        {
          name: 'test',
          domain: '.tracker.com',
          path: '/',
          secure: true,
          httpOnly: false,
          sameSite: 'none',
          partitioned: true,
          raw: 'test=value; Secure; SameSite=None; Partitioned',
        },
        {
          url: 'https://tracker.com/pixel',
          hostname: 'tracker.com',
          topLevelHostname: 'example.com',
          referer: 'https://example.com/page',
          isMainFrame: false,
          resourceType: 'image',
          isCrossSite: true,
          isSameSite: false,
          frameOrigin: 'https://example.com',
        },
      );
      expect(decision.allow).toBe(true);
      expect(decision.context).toBe('partitioned');
    });

    it('blocks SameSite=Strict cookies on cross-site requests', () => {
      const decision = engine.evaluateCookie(
        {
          name: 'test',
          domain: '.example.com',
          path: '/',
          secure: true,
          httpOnly: false,
          sameSite: 'strict',
          partitioned: false,
          raw: 'test=value; SameSite=Strict',
        },
        {
          url: 'https://other.com/page',
          hostname: 'other.com',
          topLevelHostname: 'example.com',
          referer: 'https://example.com/page',
          isMainFrame: true,
          resourceType: 'mainFrame',
          isCrossSite: true,
          isSameSite: false,
          frameOrigin: 'https://example.com',
        },
      );
      expect(decision.allow).toBe(false);
    });
  });

  describe('decision logging', () => {
    it('logs decisions', () => {
      engine.evaluate({
        url: 'https://example.com/page',
        hostname: 'example.com',
        topLevelHostname: 'example.com',
        referer: 'https://example.com/other',
        isMainFrame: false,
        resourceType: 'script',
        isCrossSite: false,
        isSameSite: true,
        frameOrigin: 'https://example.com',
      });
      const log = engine.getDecisionLog();
      expect(log.length).toBe(1);
      expect(log[0].decision.allow).toBe(true);
    });
  });
});
