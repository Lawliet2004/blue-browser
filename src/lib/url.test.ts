import { describe, it, expect } from 'vitest';
import {
  isInternalUrl,
  getInternalRoute,
  getInternalParams,
  isLikelyUrl,
  normalizeUrl,
  stripProtocolForDisplay,
  hasDangerousScheme,
  getDomain,
  isSecureUrl
} from './url';

describe('Client-side URL Helpers', () => {
  describe('isInternalUrl', () => {
    it('returns true for chrome:// URLs', () => {
      expect(isInternalUrl('chrome://settings')).toBe(true);
      expect(isInternalUrl('chrome://newtab')).toBe(true);
      expect(isInternalUrl('CHROME://TERMINAL')).toBe(true);
    });

    it('returns false for other URLs', () => {
      expect(isInternalUrl('https://chrome.com')).toBe(false);
      expect(isInternalUrl('about:blank')).toBe(false);
      expect(isInternalUrl('')).toBe(false);
    });
  });

  describe('getInternalRoute', () => {
    it('extracts routing path from chrome:// URLs', () => {
      expect(getInternalRoute('chrome://settings')).toBe('settings');
      expect(getInternalRoute('chrome://settings/appearance/')).toBe('settings/appearance');
      expect(getInternalRoute('chrome://terminal?shell=cmd')).toBe('terminal');
    });

    it('returns fallback route for empty or root chrome:// url', () => {
      expect(getInternalRoute('chrome://')).toBe('newtab');
    });
  });

  describe('getInternalParams', () => {
    it('parses URL query parameters correctly', () => {
      const params = getInternalParams('chrome://terminal?shell=bash&cwd=C:/code');
      expect(params.get('shell')).toBe('bash');
      expect(params.get('cwd')).toBe('C:/code');
    });

    it('returns empty search params if no query is present', () => {
      const params = getInternalParams('chrome://settings');
      expect([...params.keys()]).toHaveLength(0);
    });
  });

  describe('isLikelyUrl', () => {
    it('identifies standard URLs', () => {
      expect(isLikelyUrl('google.com')).toBe(true);
      expect(isLikelyUrl('https://example.com/some/path?q=1')).toBe(true);
      expect(isLikelyUrl('sub.domain.co.uk')).toBe(true);
    });

    it('identifies localhost and IPs', () => {
      expect(isLikelyUrl('localhost:3000')).toBe(true);
      expect(isLikelyUrl('127.0.0.1')).toBe(true);
    });

    it('identifies special browser schemes', () => {
      expect(isLikelyUrl('about:blank')).toBe(true);
      expect(isLikelyUrl('chrome://history')).toBe(true);
    });

    it('rejects text queries', () => {
      expect(isLikelyUrl('what is gravity')).toBe(false);
      expect(isLikelyUrl('hello world.com')).toBe(false);
    });
  });

  describe('normalizeUrl', () => {
    it('adds https:// protocol by default', () => {
      expect(normalizeUrl('example.com')).toBe('https://example.com');
      expect(normalizeUrl('sub.domain.org/path')).toBe('https://sub.domain.org/path');
    });

    it('preserves existing http/https protocols', () => {
      expect(normalizeUrl('http://example.com')).toBe('http://example.com');
      expect(normalizeUrl('https://example.com')).toBe('https://example.com');
    });

    it('adds http:// for localhost', () => {
      expect(normalizeUrl('localhost:3000')).toBe('http://localhost:3000');
    });

    it('preserves internal browser protocols', () => {
      expect(normalizeUrl('about:blank')).toBe('about:blank');
      expect(normalizeUrl('chrome://settings')).toBe('chrome://settings');
    });
  });

  describe('stripProtocolForDisplay', () => {
    it('strips http and https protocols', () => {
      expect(stripProtocolForDisplay('https://example.com/some/path')).toBe('example.com/some/path');
      expect(stripProtocolForDisplay('http://example.com/')).toBe('example.com');
    });

    it('returns empty string for internal browser urls', () => {
      expect(stripProtocolForDisplay('chrome://newtab')).toBe('');
    });

    it('handles empty input gracefully', () => {
      expect(stripProtocolForDisplay('')).toBe('');
    });
  });

  describe('hasDangerousScheme', () => {
    it('detects javascript: scheme', () => {
      expect(hasDangerousScheme('javascript:alert(1)')).toBe(true);
    });

    it('detects data: scheme', () => {
      expect(hasDangerousScheme('data:text/html,<h1>Hello</h1>')).toBe(true);
    });

    it('detects file: scheme', () => {
      expect(hasDangerousScheme('file:///C:/Windows')).toBe(true);
    });

    it('allows http, https, chrome', () => {
      expect(hasDangerousScheme('https://example.com')).toBe(false);
      expect(hasDangerousScheme('chrome://settings')).toBe(false);
    });
  });

  describe('getDomain', () => {
    it('extracts clean domain hostname', () => {
      expect(getDomain('https://www.google.com/search')).toBe('google.com');
      expect(getDomain('http://github.com/trending')).toBe('github.com');
    });

    it('returns input for invalid URLs', () => {
      expect(getDomain('not-a-url')).toBe('not-a-url');
    });
  });

  describe('isSecureUrl', () => {
    it('returns true for https', () => {
      expect(isSecureUrl('https://example.com')).toBe(true);
    });

    it('returns false for http or chrome', () => {
      expect(isSecureUrl('http://example.com')).toBe(false);
      expect(isSecureUrl('chrome://settings')).toBe(false);
    });
  });
});
