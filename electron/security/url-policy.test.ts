import { describe, it, expect } from 'vitest';
import { blockReasonForNav, blockReasonForOmnibox, blockReasonForBrowserViewNav } from './url-policy';

describe('blockReasonForNav', () => {
  it('allows http and https', () => {
    expect(blockReasonForNav('https://example.com')).toBeNull();
    expect(blockReasonForNav('http://example.com')).toBeNull();
  });

  it('allows about:blank', () => {
    expect(blockReasonForNav('about:blank')).toBeNull();
  });

  it('allows chrome:// when allowInternal=true', () => {
    expect(blockReasonForNav('chrome://settings', true)).toBeNull();
  });

  it('blocks chrome:// when allowInternal=false', () => {
    expect(blockReasonForNav('chrome://settings', false)).toBe('internal-from-web');
  });

  it('blocks javascript:', () => {
    expect(blockReasonForNav('javascript:alert(1)')).toBe('javascript-url');
  });

  it('blocks data:', () => {
    expect(blockReasonForNav('data:text/html,<script>alert(1)</script>')).toBe('data-url');
  });

  it('blocks file:', () => {
    expect(blockReasonForNav('file:///etc/passwd')).toBe('file-url');
  });

  it('blocks invalid URLs', () => {
    const result = blockReasonForNav('');
    expect(result).not.toBeNull();
  });
});

describe('blockReasonForOmnibox', () => {
  it('allows http, https, chrome://', () => {
    expect(blockReasonForOmnibox('https://example.com')).toBeNull();
    expect(blockReasonForOmnibox('chrome://settings')).toBeNull();
  });

  it('blocks dangerous schemes including file://', () => {
    expect(blockReasonForOmnibox('javascript:alert(1)')).not.toBeNull();
    expect(blockReasonForOmnibox('data:text/html,test')).not.toBeNull();
    expect(blockReasonForOmnibox('file:///etc/passwd')).toBe('file-url');
  });
});

describe('blockReasonForBrowserViewNav', () => {
  it('allows http, https', () => {
    expect(blockReasonForBrowserViewNav('https://example.com')).toBeNull();
  });

  it('blocks chrome:// from web content', () => {
    expect(blockReasonForBrowserViewNav('chrome://settings')).toBe('internal-from-web');
  });

  it('blocks dangerous schemes', () => {
    expect(blockReasonForBrowserViewNav('javascript:void(0)')).toBe('javascript-url');
    expect(blockReasonForBrowserViewNav('data:text/html,foo')).toBe('data-url');
  });

  it('handles file:// URLs based on currentUrl and allowFile parameters', () => {
    expect(blockReasonForBrowserViewNav('file:///etc/passwd')).toBe('file-url');
    expect(blockReasonForBrowserViewNav('file:///etc/passwd', 'https://example.com')).toBe('file-url');
    expect(blockReasonForBrowserViewNav('file:///etc/passwd', 'file:///C:/index.html')).toBeNull();
    expect(blockReasonForBrowserViewNav('file:///etc/passwd', undefined, true)).toBeNull();
  });
});
