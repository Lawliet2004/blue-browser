import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SafeBrowsingEngine } from './safe-browsing-engine';

vi.mock('../db/database', () => ({
  getDb: vi.fn().mockReturnValue({
    prepare: vi.fn().mockReturnValue({
      get: vi.fn(),
      all: vi.fn().mockReturnValue([]),
      run: vi.fn(),
    }),
  }),
}));

describe('SafeBrowsingEngine', () => {
  let engine: SafeBrowsingEngine;

  beforeEach(() => {
    engine = new SafeBrowsingEngine('test');
  });

  describe('local blocklist', () => {
    it('blocks known phishing domains', () => {
      const result = engine.checkUrlSync('https://secure-login-update.com/page');
      expect(result.isUnsafe).toBe(true);
      expect(result.match?.category).toBe('phishing');
    });

    it('blocks known malware domains', () => {
      const result = engine.checkUrlSync('https://free-download-software.com/file.exe');
      expect(result.isUnsafe).toBe(true);
      expect(result.match?.category).toBe('malware');
    });

    it('blocks known social engineering domains', () => {
      const result = engine.checkUrlSync('https://tech-support-number.com/call');
      expect(result.isUnsafe).toBe(true);
      expect(result.match?.category).toBe('social_engineering');
    });

    it('blocks subdomains of known malicious domains', () => {
      const result = engine.checkUrlSync('https://sub.secure-login-update.com/page');
      expect(result.isUnsafe).toBe(true);
      expect(result.match?.confidence).toBe('medium');
    });

    it('allows safe domains', () => {
      const result = engine.checkUrlSync('https://example.com/page');
      expect(result.isUnsafe).toBe(false);
    });

    it('allows major legitimate domains', () => {
      const result = engine.checkUrlSync('https://google.com/search');
      expect(result.isUnsafe).toBe(false);
    });
  });

  describe('URL pattern matching', () => {
    it('blocks URLs with suspicious patterns', () => {
      const result = engine.checkUrlSync('https://example.com/phishing/page');
      expect(result.isUnsafe).toBe(true);
      expect(result.match?.category).toBe('phishing');
    });

    it('blocks suspicious TLD patterns', () => {
      const result = engine.checkUrlSync('https://example.tk/page');
      expect(result.isUnsafe).toBe(true);
    });
  });

  describe('bypass', () => {
    it('respects bypassed origins', () => {
      engine.addBypass('secure-login-update.com');
      const result = engine.checkUrlSync('https://secure-login-update.com/page');
      expect(result.isUnsafe).toBe(false);
      expect(result.source).toBe('bypassed');
    });

    it('clears bypasses', () => {
      engine.addBypass('secure-login-update.com');
      engine.clearBypasses();
      const result = engine.checkUrlSync('https://secure-login-update.com/page');
      expect(result.isUnsafe).toBe(true);
    });
  });

  describe('async check', () => {
    it('returns result with lookup time', async () => {
      const result = await engine.checkUrl('https://example.com/page');
      expect(result.lookupTimeMs).toBeGreaterThanOrEqual(0);
      expect(result.source).toBeDefined();
    });

    it('blocks malicious URLs asynchronously', async () => {
      const result = await engine.checkUrl('https://free-download-software.com/file.exe');
      expect(result.isUnsafe).toBe(true);
    });
  });

  describe('diagnostics', () => {
    it('returns correct diagnostics', () => {
      engine.checkUrlSync('https://example.com/page');
      engine.checkUrlSync('https://secure-login-update.com/page');
      const diag = engine.getDiagnostics();
      expect(diag.totalLookups).toBe(2);
      expect(diag.blockedCount).toBe(1);
      expect(diag.localRuleCount).toBeGreaterThan(0);
    });
  });

  describe('modes', () => {
    it('updates mode', () => {
      expect(engine.getDiagnostics().mode).toBe('standard');
      engine.setMode('enhanced');
      expect(engine.getDiagnostics().mode).toBe('enhanced');
    });
  });
});
