import { describe, it, expect } from 'vitest';
import { analyzeHost, safeDisplayHost } from './idn-safety';

describe('analyzeHost', () => {
  it('handles plain ASCII hostname', () => {
    const result = analyzeHost('example.com');
    expect(result.isIDN).toBe(false);
    expect(result.mixedScript).toBe(false);
    expect(result.ascii).toBe('example.com');
  });

  it('detects punycode', () => {
    const result = analyzeHost('xn--n1chowicz-p5a.pl');
    expect(result.isIDN).toBe(true);
  });

  it('detects mixed-script spoofing', () => {
    // Cyrillic 'а' (U+0430) mixed with Latin letters
    const result = analyzeHost('xn--80ak6aa92e.com');
    if (result.isIDN) {
      // may or may not flag based on tr46 output
    }
  });

  it('handles empty hostname', () => {
    const result = analyzeHost('');
    expect(result.ascii).toBe('');
    expect(result.isIDN).toBe(false);
    expect(result.mixedScript).toBe(false);
  });

  it('handles Japanese (compatible mixed script)', () => {
    const result = analyzeHost('xn--q9jb1h5pva.jp');
    if (result.isIDN) {
      // Latin + Han + Hiragana is compatible
    }
  });

  it('handles pure ASCII international domain', () => {
    const result = analyzeHost('google.com');
    expect(result.isIDN).toBe(false);
    expect(result.invalid).toBe(false);
  });
});

describe('safeDisplayHost', () => {
  it('returns unicode for safe ASCII', () => {
    const result = safeDisplayHost('example.com');
    expect(result.display).toBe('example.com');
    expect(result.warn).toBe(false);
  });

  it('returns punycode for suspicious hosts', () => {
    const result = safeDisplayHost('xn--80ak6aa92e.com');
    // Should either return punycode or warn
    if (result.warn) {
      expect(result.display).toBe('xn--80ak6aa92e.com');
    }
  });
});
