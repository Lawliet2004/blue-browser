import { describe, it, expect, beforeEach } from 'vitest';
import { parseRuleLine, parseFilterList, patternToRegex } from './rule-parser';
import { compileRules } from './rule-compiler';
import { evaluateRequest } from './request-evaluator';
import { AdblockEngine, getAdblockEngine } from './adblock-engine';
import { getCosmeticFilters, clearCosmeticCache } from './cosmetic-filter';

describe('rule-parser', () => {
  it('parses domain anchor rules', () => {
    const rule = parseRuleLine('||doubleclick.net^') as any;
    expect(rule).not.toBeNull();
    expect(rule.kind).toBe('network');
    expect(rule.matchType).toBe('domain-anchor');
    expect(rule.anchorHost).toBe('doubleclick.net');
    expect(rule.isException).toBe(false);
  });

  it('parses exception rules', () => {
    const rule = parseRuleLine('@@||example.com/allow^') as any;
    expect(rule).not.toBeNull();
    expect(rule.isException).toBe(true);
  });

  it('parses rules with options', () => {
    const rule = parseRuleLine('||tracker.com^$third-party,domain=example.com') as any;
    expect(rule).not.toBeNull();
    expect(rule.thirdParty).toBe(true);
    expect(rule.domainOption).toContain('example.com');
  });

  it('parses cosmetic filters', () => {
    const rule = parseRuleLine('##.ad-container') as any;
    expect(rule).not.toBeNull();
    expect(rule.kind).toBe('cosmetic');
    expect(rule.selector).toBe('.ad-container');
    expect(rule.domains).toBeNull();
  });

  it('parses domain-specific cosmetic filters', () => {
    const rule = parseRuleLine('example.com##.ad-banner') as any;
    expect(rule).not.toBeNull();
    expect(rule.kind).toBe('cosmetic');
    expect(rule.selector).toBe('.ad-banner');
    expect(rule.domains).toContain('example.com');
  });

  it('parses cosmetic exception filters', () => {
    const rule = parseRuleLine('example.com#@#.ad-banner') as any;
    expect(rule).not.toBeNull();
    expect(rule.kind).toBe('cosmetic');
    expect(rule.isException).toBe(true);
  });

  it('skips comments', () => {
    expect(parseRuleLine('! this is a comment')).toBeNull();
    expect(parseRuleLine('[Adblock Plus]')).toBeNull();
  });

  it('skips unsupported rule types', () => {
    expect(parseRuleLine('||bad.com^$badfilter')).toBeNull();
    expect(parseRuleLine('||bad.com^$redirect=noop.js')).toBeNull();
    expect(parseRuleLine('##.ad:has(.child)')).toBeNull();
  });

  it('parses literal pattern rules', () => {
    const rule = parseRuleLine('advertisement.js') as any;
    expect(rule).not.toBeNull();
    expect(rule.matchType).toBe('literal');
  });

  it('parses wildcard regex rules', () => {
    const rule = parseRuleLine('*/ad-banner*') as any;
    expect(rule).not.toBeNull();
    expect(rule.matchType).toBe('regex');
    expect(rule.regex).not.toBeNull();
  });

  it('parses start-anchor rules', () => {
    const rule = parseRuleLine('|https://ads.example.com') as any;
    expect(rule).not.toBeNull();
    expect(rule.matchType).toBe('start-anchor');
  });

  it('parses resource type options', () => {
    const rule = parseRuleLine('||ads.com^$image,script') as any;
    expect(rule).not.toBeNull();
    expect(rule.resourceTypes).toContain('image');
    expect(rule.resourceTypes).toContain('script');
  });
});

describe('pattern-to-regex', () => {
  it('converts wildcard * to regex', () => {
    const re = patternToRegex('/ad*banner/', false);
    expect(re.test('/ad-foo-banner/')).toBe(true);
    expect(re.test('/adbanner/')).toBe(true);
  });
});

describe('rule-compiler', () => {
  it('compiles domain anchor rules into map', () => {
    const rules = parseFilterList('||doubleclick.net^\n||google-analytics.com^');
    const compiled = compileRules(rules);
    expect(compiled.domainAnchorMap.has('doubleclick.net')).toBe(true);
    expect(compiled.domainAnchorMap.has('google-analytics.com')).toBe(true);
  });

  it('compiles cosmetic rules into map', () => {
    const rules = parseFilterList('##.ad-container\nexample.com##.ad-banner');
    const compiled = compileRules(rules);
    expect(compiled.cosmeticMap.has('*')).toBe(true);
    expect(compiled.cosmeticMap.has('example.com')).toBe(true);
  });

  it('handles subdomain matching for domain anchors', () => {
    const rules = parseFilterList('||example.com^');
    const compiled = compileRules(rules);
    expect(compiled.domainAnchorMap.has('example.com')).toBe(true);
  });
});

describe('request-evaluator', () => {
  it('blocks requests matching domain anchor rules', () => {
    const rules = parseFilterList('||doubleclick.net^');
    const compiled = compileRules(rules);
    const result = evaluateRequest(compiled, {
      url: 'https://ad.doubleclick.net/pixel',
      hostname: 'ad.doubleclick.net',
      documentHostname: 'example.com',
      resourceType: 'image',
      isThirdParty: true,
    });
    expect(result.blocked).toBe(true);
  });

  it('allows requests not matching any rules', () => {
    const rules = parseFilterList('||doubleclick.net^');
    const compiled = compileRules(rules);
    const result = evaluateRequest(compiled, {
      url: 'https://example.com/page',
      hostname: 'example.com',
      documentHostname: 'example.com',
      resourceType: 'document',
      isThirdParty: false,
    });
    expect(result.blocked).toBe(false);
  });

  it('exception rules override block rules', () => {
    const rules = parseFilterList('||example.com^\n@@||example.com/allow^');
    const compiled = compileRules(rules);
    const result = evaluateRequest(compiled, {
      url: 'https://example.com/allow/path',
      hostname: 'example.com',
      documentHostname: 'other.com',
      resourceType: 'script',
      isThirdParty: true,
    });
    expect(result.blocked).toBe(false);
    expect(result.isException).toBe(true);
  });

  it('respects third-party filter', () => {
    const rules = parseFilterList('||tracker.com^$third-party');
    const compiled = compileRules(rules);
    const result1 = evaluateRequest(compiled, {
      url: 'https://tracker.com/pixel',
      hostname: 'tracker.com',
      documentHostname: 'example.com',
      resourceType: 'image',
      isThirdParty: true,
    });
    expect(result1.blocked).toBe(true);

    const result2 = evaluateRequest(compiled, {
      url: 'https://tracker.com/page',
      hostname: 'tracker.com',
      documentHostname: 'tracker.com',
      resourceType: 'document',
      isThirdParty: false,
    });
    expect(result2.blocked).toBe(false);
  });

  it('respects resource type filter', () => {
    const rules = parseFilterList('||ads.com^$image');
    const compiled = compileRules(rules);
    const result1 = evaluateRequest(compiled, {
      url: 'https://ads.com/banner',
      hostname: 'ads.com',
      documentHostname: 'example.com',
      resourceType: 'image',
      isThirdParty: true,
    });
    expect(result1.blocked).toBe(true);

    const result2 = evaluateRequest(compiled, {
      url: 'https://ads.com/script',
      hostname: 'ads.com',
      documentHostname: 'example.com',
      resourceType: 'script',
      isThirdParty: true,
    });
    expect(result2.blocked).toBe(false);
  });
});

describe('cosmetic-filter', () => {
  it('generates CSS for matching hostname', () => {
    const rules = parseFilterList('##.ad-container\nexample.com##.site-ad');
    const compiled = compileRules(rules);
    const result = getCosmeticFilters(compiled, 'example.com');
    expect(result.css).toContain('.ad-container');
    expect(result.css).toContain('.site-ad');
    expect(result.selectorCount).toBe(2);
  });

  it('generates CSS for global rules only on non-matching domains', () => {
    const rules = parseFilterList('##.ad-container\nexample.com##.site-ad');
    const compiled = compileRules(rules);
    const result = getCosmeticFilters(compiled, 'other.com');
    expect(result.css).toContain('.ad-container');
    expect(result.css).not.toContain('.site-ad');
    expect(result.selectorCount).toBe(1);
  });

  it('respects cosmetic exceptions', () => {
    clearCosmeticCache();
    const rules = parseFilterList('##.ad-container\nexample.com#@#.ad-container');
    const compiled = compileRules(rules);
    const result = getCosmeticFilters(compiled, 'example.com');
    expect(result.selectorCount).toBe(0);
  });

  it('caches results', () => {
    clearCosmeticCache();
    const rules = parseFilterList('##.ad-container');
    const compiled = compileRules(rules);
    const result1 = getCosmeticFilters(compiled, 'example.com');
    const result2 = getCosmeticFilters(compiled, 'example.com');
    expect(result1).toBe(result2); // same reference
  });
});

describe('AdblockEngine', () => {
  it('has correct initial state', () => {
    const engine = new AdblockEngine();
    const diag = engine.getDiagnostics();
    expect(diag.totalBlocked).toBe(0);
    expect(diag.blockingMode).toBe('standard');
  });

  it('supports site allowlist', () => {
    const engine = new AdblockEngine();
    engine.addSiteAllowlist('default', 'https://example.com');
    expect(engine.isSiteAllowlisted('default', 'https://example.com')).toBe(true);
    engine.removeSiteAllowlist('default', 'https://example.com');
    expect(engine.isSiteAllowlisted('default', 'https://example.com')).toBe(false);
  });

  it('tracks tab block counts', () => {
    const engine = new AdblockEngine();
    engine.incrementTabBlockCount(1);
    engine.incrementTabBlockCount(1);
    expect(engine.getTabBlockCount(1)).toBe(2);
    engine.clearTabBlockCount(1);
    expect(engine.getTabBlockCount(1)).toBe(0);
  });

  it('supports blocking modes', () => {
    const engine = new AdblockEngine();
    expect(engine.getBlockingMode()).toBe('standard');
    engine.setBlockingMode('aggressive');
    expect(engine.getBlockingMode()).toBe('aggressive');
  });
});
