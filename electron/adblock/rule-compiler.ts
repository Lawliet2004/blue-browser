/**
 * Rule compiler: converts parsed rules into optimized lookup structures
 * for fast request-time evaluation.
 *
 * Data structures:
 *   - Domain anchor map: hostname → NetworkRule[] (O(1) lookup)
 *   - Literal map: substring → NetworkRule[] (O(1) lookup)
 *   - Regex list: NetworkRule[] with compiled RegExp (linear scan)
 *   - Cosmetic rules: domain → CosmeticRule[]
 */

import type { NetworkRule, CosmeticRule, ParsedRule } from './rule-parser';

export interface CompiledRuleSet {
  /** Domain-anchor rules keyed by lowercase hostname (exact + parent domain walk) */
  domainAnchorMap: Map<string, NetworkRule[]>;
  /** Literal substring rules keyed by the literal string */
  literalMap: Map<string, NetworkRule[]>;
  /** All rules that need regex matching */
  regexRules: NetworkRule[];
  /** Cosmetic rules keyed by domain (or '*' for global) */
  cosmeticMap: Map<string, CosmeticRule[]>;
  /** Cosmetic exception rules keyed by domain */
  cosmeticExceptionMap: Map<string, CosmeticRule[]>;
  /** Total rule counts for diagnostics */
  stats: {
    networkRules: number;
    cosmeticRules: number;
    exceptionRules: number;
    domainAnchored: number;
    literal: number;
    regex: number;
  };
}

/**
 * Compile an array of parsed rules into an optimized rule set.
 */
export function compileRules(rules: ParsedRule[]): CompiledRuleSet {
  const domainAnchorMap = new Map<string, NetworkRule[]>();
  const literalMap = new Map<string, NetworkRule[]>();
  const regexRules: NetworkRule[] = [];
  const cosmeticMap = new Map<string, CosmeticRule[]>();
  const cosmeticExceptionMap = new Map<string, CosmeticRule[]>();

  let networkCount = 0;
  let cosmeticCount = 0;
  let exceptionCount = 0;
  let domainAnchoredCount = 0;
  let literalCount = 0;
  let regexCount = 0;

  for (const rule of rules) {
    if (rule.kind === 'network') {
      networkCount++;
      if (rule.isException) exceptionCount++;

      switch (rule.matchType) {
        case 'domain-anchor': {
          if (!rule.anchorHost) break;
          domainAnchoredCount++;
          // Index by the anchor host AND its parent domains for subdomain matching
          const host = rule.anchorHost;
          const existing = domainAnchorMap.get(host);
          if (existing) {
            existing.push(rule);
          } else {
            domainAnchorMap.set(host, [rule]);
          }
          // Also index by parent domains for subdomain matching
          let dotIdx = host.indexOf('.');
          while (dotIdx !== -1) {
            const parent = host.slice(dotIdx + 1);
            const parentRules = domainAnchorMap.get(parent);
            if (parentRules) {
              parentRules.push(rule);
            } else {
              domainAnchorMap.set(parent, [rule]);
            }
            dotIdx = host.indexOf('.', dotIdx + 1);
          }
          break;
        }
        case 'literal': {
          literalCount++;
          const key = rule.pattern.toLowerCase();
          const existing = literalMap.get(key);
          if (existing) {
            existing.push(rule);
          } else {
            literalMap.set(key, [rule]);
          }
          break;
        }
        default: {
          regexCount++;
          regexRules.push(rule);
          break;
        }
      }
    } else if (rule.kind === 'cosmetic') {
      cosmeticCount++;
      if (rule.isException) exceptionCount++;

      const targetMap = rule.isException ? cosmeticExceptionMap : cosmeticMap;

      if (rule.domains) {
        for (const domain of rule.domains) {
          const existing = targetMap.get(domain);
          if (existing) {
            existing.push(rule);
          } else {
            targetMap.set(domain, [rule]);
          }
        }
      } else {
        // Global cosmetic rule
        const existing = targetMap.get('*');
        if (existing) {
          existing.push(rule);
        } else {
          targetMap.set('*', [rule]);
        }
      }
    }
  }

  return {
    domainAnchorMap,
    literalMap,
    regexRules,
    cosmeticMap,
    cosmeticExceptionMap,
    stats: {
      networkRules: networkCount,
      cosmeticRules: cosmeticCount,
      exceptionRules: exceptionCount,
      domainAnchored: domainAnchoredCount,
      literal: literalCount,
      regex: regexCount,
    },
  };
}

/**
 * Merge multiple compiled rule sets into one.
 */
export function mergeRuleSets(...sets: CompiledRuleSet[]): CompiledRuleSet {
  const merged = compileRules([]); // empty initial set

  for (const set of sets) {
    mergeMap(merged.domainAnchorMap, set.domainAnchorMap);
    mergeMap(merged.literalMap, set.literalMap);
    merged.regexRules.push(...set.regexRules);
    mergeMap(merged.cosmeticMap, set.cosmeticMap);
    mergeMap(merged.cosmeticExceptionMap, set.cosmeticExceptionMap);
    merged.stats.networkRules += set.stats.networkRules;
    merged.stats.cosmeticRules += set.stats.cosmeticRules;
    merged.stats.exceptionRules += set.stats.exceptionRules;
    merged.stats.domainAnchored += set.stats.domainAnchored;
    merged.stats.literal += set.stats.literal;
    merged.stats.regex += set.stats.regex;
  }

  return merged;
}

function mergeMap<T>(target: Map<string, T[]>, source: Map<string, T[]>): void {
  for (const [key, values] of source) {
    const existing = target.get(key);
    if (existing) {
      existing.push(...values);
    } else {
      target.set(key, [...values]);
    }
  }
}
