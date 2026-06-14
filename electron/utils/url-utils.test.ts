import { describe, it, expect } from 'vitest';
import {
  isInternalUrl,
  getInternalRoute,
  isSecureUrl,
  isLikelyUrl,
  normalizeUrl,
  buildSearchUrl,
  resolveInput,
  stripProtocolForDisplay,
  getDomain,
} from './url-utils';
import type { SearchEngine } from '../../shared/settings-types';

const google: SearchEngine = {
  id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s',
  keyword: 'google.com', builtin: true,
};

const ddg: SearchEngine = {
  id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=',
  keyword: 'duckduckgo.com', builtin: true,
};

describe('Electron URL Utils', () => {
  describe('isInternalUrl', () => {
    it('returns true for chrome:// URLs', () => {
      expect(isInternalUrl('chrome://settings')).toBe(true);
      expect(isInternalUrl('chrome://newtab')).toBe(true);
    });
    it('returns false for external URLs', () => {
      expect(isInternalUrl('https://example.com')).toBe(false);
      expect(isInternalUrl('')).toBe(false);
    });
  });

  describe('getInternalRoute', () => {
    it('extracts route from chrome:// URLs', () => {
      expect(getInternalRoute('chrome://settings')).toBe('settings');
      expect(getInternalRoute('chrome://settings/appearance/')).toBe('settings/appearance');
      expect(getInternalRoute('chrome://terminal?shell=cmd')).toBe('terminal');
    });
    it('returns null for non-internal URLs', () => {
      expect(getInternalRoute('https://example.com')).toBeNull();
    });
  });

  describe('isSecureUrl', () => {
    it('detects secure schemes', () => {
      expect(isSecureUrl('https://example.com')).toBe(true);
      expect(isSecureUrl('chrome://settings')).toBe(true);
      expect(isSecureUrl('file:///C:/test.html')).toBe(true);
      expect(isSecureUrl('about:blank')).toBe(true);
    });
    it('rejects insecure schemes', () => {
      expect(isSecureUrl('http://example.com')).toBe(false);
      expect(isSecureUrl('ws://example.com')).toBe(false);
    });
  });

  describe('isLikelyUrl', () => {
    it('identifies standard URLs', () => {
      expect(isLikelyUrl('example.com')).toBe(true);
      expect(isLikelyUrl('https://example.com/path')).toBe(true);
      expect(isLikelyUrl('sub.domain.co.uk')).toBe(true);
    });
    it('identifies localhost and IPs', () => {
      expect(isLikelyUrl('localhost:3000')).toBe(true);
      expect(isLikelyUrl('127.0.0.1')).toBe(true);
      expect(isLikelyUrl('192.168.1.1:8080')).toBe(true);
    });
    it('identifies about: and chrome: schemes', () => {
      expect(isLikelyUrl('about:blank')).toBe(true);
      expect(isLikelyUrl('chrome://settings')).toBe(true);
    });
    it('rejects text queries', () => {
      expect(isLikelyUrl('what is gravity')).toBe(false);
      expect(isLikelyUrl('')).toBe(false);
    });
  });

  describe('normalizeUrl', () => {
    it('adds https:// by default', () => {
      expect(normalizeUrl('example.com')).toBe('https://example.com');
    });
    it('preserves existing http/https', () => {
      expect(normalizeUrl('http://example.com')).toBe('http://example.com');
      expect(normalizeUrl('https://example.com')).toBe('https://example.com');
    });
    it('adds http:// for localhost and IPs', () => {
      expect(normalizeUrl('localhost:3000')).toBe('http://localhost:3000');
      expect(normalizeUrl('192.168.1.1')).toBe('http://192.168.1.1');
    });
    it('preserves about: and chrome: schemes', () => {
      expect(normalizeUrl('about:blank')).toBe('about:blank');
      expect(normalizeUrl('chrome://settings')).toBe('chrome://settings');
    });
  });

  describe('buildSearchUrl', () => {
    it('replaces %s placeholder', () => {
      expect(buildSearchUrl(google, 'hello world')).toBe('https://www.google.com/search?q=hello%20world');
    });
    it('appends query when no %s', () => {
      expect(buildSearchUrl(ddg, 'test')).toBe('https://duckduckgo.com/?q=test');
    });
  });

  describe('resolveInput', () => {
    it('resolves URL-shaped input', () => {
      expect(resolveInput('example.com', google)).toBe('https://example.com');
      expect(resolveInput('https://github.com', google)).toBe('https://github.com');
    });
    it('falls back to search for non-URL text', () => {
      expect(resolveInput('hello world', google)).toBe('https://www.google.com/search?q=hello%20world');
    });
  });

  describe('stripProtocolForDisplay', () => {
    it('strips http/https', () => {
      expect(stripProtocolForDisplay('https://example.com/path')).toBe('example.com/path');
      expect(stripProtocolForDisplay('http://example.com/')).toBe('example.com');
    });
    it('handles empty', () => {
      expect(stripProtocolForDisplay('')).toBe('');
    });
  });

  describe('getDomain', () => {
    it('extracts hostname without www', () => {
      expect(getDomain('https://www.google.com/search')).toBe('google.com');
      expect(getDomain('http://github.com')).toBe('github.com');
    });
    it('returns raw string on parse failure', () => {
      expect(getDomain('not-a-url')).toBe('not-a-url');
    });
  });
});
