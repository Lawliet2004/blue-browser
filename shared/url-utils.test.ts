import { describe, it, expect } from 'vitest';
import { isInternalUrl, getInternalRoute, isLikelyUrl, normalizeUrl, stripProtocolForDisplay, getDomain, isSecureUrl, resolveInput, buildSearchUrl } from '../electron/utils/url-utils';
import type { SearchEngine } from './settings-types';

const google: SearchEngine = {
  id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s', keyword: 'google.com', builtin: true,
};

describe('isInternalUrl', () => {
  it('detects chrome:// URLs', () => {
    expect(isInternalUrl('chrome://newtab')).toBe(true);
    expect(isInternalUrl('chrome://history')).toBe(true);
    expect(isInternalUrl('chrome://settings')).toBe(true);
  });

  it('rejects external URLs', () => {
    expect(isInternalUrl('https://google.com')).toBe(false);
    expect(isInternalUrl('http://example.com')).toBe(false);
    expect(isInternalUrl('about:blank')).toBe(false);
    expect(isInternalUrl('')).toBe(false);
  });
});

describe('getInternalRoute', () => {
  it('extracts route from chrome:// URLs', () => {
    expect(getInternalRoute('chrome://newtab')).toBe('newtab');
    expect(getInternalRoute('chrome://settings')).toBe('settings');
    expect(getInternalRoute('chrome://settings/appearance')).toBe('settings/appearance');
    expect(getInternalRoute('chrome://terminal?shell=bash')).toBe('terminal');
    expect(getInternalRoute('chrome://history/')).toBe('history');
  });

  it('returns null for non-internal URLs', () => {
    expect(getInternalRoute('https://example.com')).toBeNull();
    expect(getInternalRoute('')).toBeNull();
  });
});

describe('isLikelyUrl', () => {
  it('detects URLs', () => {
    expect(isLikelyUrl('example.com')).toBe(true);
    expect(isLikelyUrl('https://example.com')).toBe(true);
    expect(isLikelyUrl('localhost:3000')).toBe(true);
    expect(isLikelyUrl('127.0.0.1:8080')).toBe(true);
  });

  it('rejects search queries', () => {
    expect(isLikelyUrl('hello world')).toBe(false);
    expect(isLikelyUrl('what is the weather')).toBe(false);
  });

  it('handles about: schemes', () => {
    expect(isLikelyUrl('about:blank')).toBe(true);
    expect(isLikelyUrl('chrome://settings')).toBe(true);
  });
});

describe('normalizeUrl', () => {
  it('adds https:// by default', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com');
  });

  it('preserves existing http://', () => {
    expect(normalizeUrl('http://example.com')).toBe('http://example.com');
  });

  it('preserves existing https://', () => {
    expect(normalizeUrl('https://example.com')).toBe('https://example.com');
  });

  it('adds http:// for localhost', () => {
    expect(normalizeUrl('localhost:3000')).toBe('http://localhost:3000');
  });
});

describe('resolveInput', () => {
  it('resolves URL-shaped input', () => {
    expect(resolveInput('example.com', google)).toBe('https://example.com');
    expect(resolveInput('https://example.com', google)).toBe('https://example.com');
  });

  it('resolves search query', () => {
    const result = resolveInput('hello world', google);
    expect(result).toBe('https://www.google.com/search?q=hello%20world');
  });

  it('preserves about: scheme', () => {
    expect(resolveInput('about:blank', google)).toBe('about:blank');
  });

  it('handles chrome://', () => {
    expect(resolveInput('chrome://settings', google)).toBe('chrome://settings');
  });
});

describe('getDomain', () => {
  it('extracts hostname', () => {
    expect(getDomain('https://www.google.com/search')).toBe('google.com');
    expect(getDomain('https://github.com')).toBe('github.com');
    expect(getDomain('http://localhost:3000/foo')).toBe('localhost');
  });

  it('returns raw string on parse failure', () => {
    expect(getDomain('not-a-url')).toBe('not-a-url');
  });
});

describe('isSecureUrl', () => {
  it('detects secure schemes', () => {
    expect(isSecureUrl('https://example.com')).toBe(true);
    expect(isSecureUrl('http://example.com')).toBe(false);
    expect(isSecureUrl('chrome://newtab')).toBe(true);
    expect(isSecureUrl('file:///C:/test.html')).toBe(true);
    expect(isSecureUrl('about:blank')).toBe(true);
  });
});

describe('stripProtocolForDisplay', () => {
  it('strips protocol', () => {
    expect(stripProtocolForDisplay('https://example.com/path')).toBe('example.com/path');
    expect(stripProtocolForDisplay('http://example.com/')).toBe('example.com');
  });

  it('handles empty', () => {
    expect(stripProtocolForDisplay('')).toBe('');
  });
});
