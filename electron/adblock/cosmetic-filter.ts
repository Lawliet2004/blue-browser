/**
 * Cosmetic filtering engine.
 *
 * Generates CSS rules to hide ad elements on pages. This is separate from
 * network blocking — even if a network request gets through, the visual
 * container can still be hidden.
 *
 * The engine:
 *  - Looks up cosmetic rules matching the page's hostname
 *  - Respects exception rules (#@#)
 *  - Generates a CSS string for injection via webContents.insertCSS()
 *  - Caches per-domain CSS to avoid recomputation
 */

import type { CosmeticRule } from './rule-parser';
import type { CompiledRuleSet } from './rule-compiler';

export interface CosmeticFilterResult {
  /** CSS string to inject (empty if no rules match) */
  css: string;
  /** Number of selectors applied */
  selectorCount: number;
  /** Domains that were matched */
  matchedDomains: string[];
}

const cssCache = new Map<string, CosmeticFilterResult>();

/**
 * Clear the cosmetic filter CSS cache (e.g., when rules are updated).
 */
export function clearCosmeticCache(): void {
  cssCache.clear();
}

/**
 * Generate cosmetic filter CSS for a given hostname.
 * The CSS hides elements matching the selectors.
 */
export function getCosmeticFilters(
  rules: CompiledRuleSet,
  hostname: string,
): CosmeticFilterResult {
  // Check cache
  const cached = cssCache.get(hostname);
  if (cached) return cached;

  const matchedSelectors = new Set<string>();
  const matchedDomains: string[] = [];

  // 1. Collect global cosmetic rules
  const globalRules = rules.cosmeticMap.get('*');
  if (globalRules) {
    for (const rule of globalRules) {
      matchedSelectors.add(rule.selector);
    }
    if (globalRules.length > 0) matchedDomains.push('*');
  }

  // 2. Collect domain-specific rules
  // Walk hostname and its parents for subdomain matching
  const domainsToCheck = getDomainsToCheck(hostname);
  for (const domain of domainsToCheck) {
    const domainRules = rules.cosmeticMap.get(domain);
    if (domainRules) {
      for (const rule of domainRules) {
        matchedSelectors.add(rule.selector);
      }
      if (domainRules.length > 0) matchedDomains.push(domain);
    }
  }

  // 3. Apply exception rules
  const exceptionSelectors = new Set<string>();

  // Global exceptions
  const globalExceptions = rules.cosmeticExceptionMap.get('*');
  if (globalExceptions) {
    for (const rule of globalExceptions) {
      exceptionSelectors.add(rule.selector);
    }
  }

  // Domain-specific exceptions
  for (const domain of domainsToCheck) {
    const domainExceptions = rules.cosmeticExceptionMap.get(domain);
    if (domainExceptions) {
      for (const rule of domainExceptions) {
        exceptionSelectors.add(rule.selector);
      }
    }
  }

  // 4. Remove exception selectors
  for (const exc of exceptionSelectors) {
    matchedSelectors.delete(exc);
  }

  // 5. Generate CSS
  let css = '';
  if (matchedSelectors.size > 0) {
    // Group selectors into a single rule for performance
    const selectorArray = Array.from(matchedSelectors);
    css = selectorArray.join(',\n') + ' {\n  display: none !important;\n  visibility: hidden !important;\n  height: 0 !important;\n  max-height: 0 !important;\n  overflow: hidden !important;\n  opacity: 0 !important;\n  pointer-events: none !important;\n  position: absolute !important;\n  left: -9999px !important;\n}\n';
  }

  const result: CosmeticFilterResult = {
    css,
    selectorCount: matchedSelectors.size,
    matchedDomains,
  };

  // Cache result (bounded)
  if (cssCache.size > 500) {
    const first = cssCache.keys().next().value;
    if (first !== undefined) cssCache.delete(first);
  }
  cssCache.set(hostname, result);

  return result;
}

/**
 * Get all domain suffixes to check for rules.
 * For "sub.example.com" → ["sub.example.com", "example.com", "com"]
 */
function getDomainsToCheck(hostname: string): string[] {
  const domains: string[] = [];
  let current = hostname;
  while (current) {
    domains.push(current);
    const dotIdx = current.indexOf('.');
    if (dotIdx === -1) break;
    current = current.slice(dotIdx + 1);
  }
  return domains;
}
