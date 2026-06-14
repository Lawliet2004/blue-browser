import { describe, it, expect, beforeEach, vi } from 'vitest';
import { IdentityService } from './identity-service';

vi.mock('../db/database', () => ({
  getDb: vi.fn().mockReturnValue({
    prepare: vi.fn().mockReturnValue({
      get: vi.fn(),
      run: vi.fn(),
    }),
  }),
}));

describe('IdentityService', () => {
  let service: IdentityService;

  beforeEach(() => {
    service = new IdentityService('test');
  });

  describe('modes', () => {
    it('starts in realistic mode', () => {
      expect(service.getMode()).toBe('realistic');
    });

    it('switches to privacy mode', () => {
      service.setMode('privacy');
      expect(service.getMode()).toBe('privacy');
    });

    it('switches to compatibility mode', () => {
      service.setMode('compatibility');
      expect(service.getMode()).toBe('compatibility');
    });

    it('switches to custom mode', () => {
      service.setMode('custom');
      expect(service.getMode()).toBe('custom');
    });
  });

  describe('profile', () => {
    it('returns a profile with all required fields', () => {
      const profile = service.getProfile();
      expect(profile.userAgent).toBeTruthy();
      expect(profile.secChUa).toBeTruthy();
      expect(profile.secChUaMobile).toBeTruthy();
      expect(profile.secChUaPlatform).toBeTruthy();
      expect(profile.platform).toBeTruthy();
      expect(profile.vendor).toBeTruthy();
    });

    it('updates custom profile', () => {
      service.setCustomProfile({
        userAgent: 'Custom UA',
        secChUa: '"Custom";v="1"',
      });
      const profile = service.getProfile();
      expect(profile.userAgent).toBe('Custom UA');
      expect(profile.secChUa).toBe('"Custom";v="1"');
      expect(service.getMode()).toBe('custom');
    });

    it('different modes have different profiles', () => {
      service.setMode('realistic');
      const realistic = service.getProfile();
      service.setMode('privacy');
      const privacy = service.getProfile();
      // Privacy mode doesn't include browser brand name in Sec-CH-UA
      expect(privacy.secChUa).not.toContain('Google Chrome');
      expect(realistic.secChUa).toContain('Google Chrome');
    });
  });

  describe('header rewriting', () => {
    it('applies User-Agent to headers', () => {
      const headers = service.applyToHeaders({ 'Accept': 'text/html' });
      expect(headers['User-Agent']).toBeTruthy();
      expect(headers['Accept']).toBe('text/html');
    });

    it('applies Client Hints headers', () => {
      const headers = service.applyToHeaders({});
      expect(headers['Sec-CH-UA']).toBeTruthy();
      expect(headers['Sec-CH-UA-Mobile']).toBeTruthy();
      expect(headers['Sec-CH-UA-Platform']).toBeTruthy();
    });

    it('preserves existing headers', () => {
      const headers = service.applyToHeaders({
        'Accept': 'text/html',
        'X-Custom': 'value',
      });
      expect(headers['Accept']).toBe('text/html');
      expect(headers['X-Custom']).toBe('value');
    });
  });

  describe('site overrides', () => {
    it('adds site override', () => {
      service.addSiteOverride('example.com', { userAgent: 'Custom UA' });
      const overrides = service.getSiteOverrides();
      expect(overrides).toHaveLength(1);
      expect(overrides[0].hostname).toBe('example.com');
    });

    it('applies site override to headers', () => {
      service.addSiteOverride('example.com', { userAgent: 'Custom UA' });
      const headers = service.applyToHeaders({}, 'example.com');
      expect(headers['User-Agent']).toBe('Custom UA');
    });

    it('removes site override', () => {
      service.addSiteOverride('example.com', { userAgent: 'Custom UA' });
      service.removeSiteOverride('example.com');
      const overrides = service.getSiteOverrides();
      expect(overrides).toHaveLength(0);
    });

    it('does not apply override to other sites', () => {
      service.addSiteOverride('example.com', { userAgent: 'Custom UA' });
      const headers = service.applyToHeaders({}, 'other.com');
      expect(headers['User-Agent']).not.toBe('Custom UA');
    });
  });

  describe('navigator overrides', () => {
    it('generates JavaScript override code', () => {
      const code = service.getNavigatorOverrides();
      expect(code).toContain('navigator.platform');
      expect(code).toContain('navigator.vendor');
    });

    it('includes correct platform value', () => {
      const code = service.getNavigatorOverrides();
      expect(code).toContain('Win32');
    });
  });

  describe('diagnostics', () => {
    it('returns diagnostics with limitations', () => {
      const diag = service.getDiagnostics();
      expect(diag.mode).toBe('realistic');
      expect(diag.limitations.length).toBeGreaterThan(0);
      expect(diag.controllableSurfaces.length).toBeGreaterThan(0);
      expect(diag.uncontrollableSurfaces.length).toBeGreaterThan(0);
    });

    it('reports site override count', () => {
      service.addSiteOverride('example.com', { userAgent: 'Custom' });
      const diag = service.getDiagnostics();
      expect(diag.siteOverrides).toBe(1);
    });
  });
});
