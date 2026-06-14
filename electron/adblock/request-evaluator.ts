/**
 * Request evaluator: evaluates a URL/request against compiled rules
 * to determine if it should be blocked.
 *
 * Evaluation order:
 *   1. Check allowlist (exception) rules first — if matched, allow
 *   2. Check block rules — if matched, block
 *   3. Default: allow
 *
 * Performance: domain-anchor and literal rules use O(1) map lookups.
 * Only regex rules require linear scan.
 */

import type { NetworkRule, ResourceType } from './rule-parser';
import type { CompiledRuleSet } from './rule-compiler';

export interface RequestContext {
  /** Full request URL */
  url: string;
  /** Lowercase hostname of the request URL */
  hostname: string;
  /** Lowercase hostname of the page initiating the request (the "document" origin) */
  documentHostname: string;
  /** Resource type (maps to Electron's resourceType) */
  resourceType: ResourceType | string;
  /** Is this a third-party request (document host ≠ request host)? */
  isThirdParty: boolean;
}

export interface EvaluationResult {
  /** Should this request be blocked? */
  blocked: boolean;
  /** Was this an exception (allowlist) match? */
  isException: boolean;
  /** The rule that matched (if any) */
  matchedRule: NetworkRule | null;
  /** Evaluation time in microseconds */
  evalTimeUs: number;
}

/**
 * Evaluate a request against a compiled rule set.
 * Returns whether the request should be blocked.
 */
export function evaluateRequest(
  rules: CompiledRuleSet,
  context: RequestContext,
): EvaluationResult {
  const start = performance.now();

  // 1. Check for exception (allowlist) rules first
  const allowRule = findMatchingRule(rules, context, true);
  if (allowRule) {
    return {
      blocked: false,
      isException: true,
      matchedRule: allowRule,
      evalTimeUs: (performance.now() - start) * 1000,
    };
  }

  // 2. Check for block rules
  const blockRule = findMatchingRule(rules, context, false);
  if (blockRule) {
    return {
      blocked: true,
      isException: false,
      matchedRule: blockRule,
      evalTimeUs: (performance.now() - start) * 1000,
    };
  }

  return {
    blocked: false,
    isException: false,
    matchedRule: null,
    evalTimeUs: (performance.now() - start) * 1000,
  };
}

/**
 * Find a matching rule from the compiled set.
 * @param exceptionOnly If true, only consider exception rules.
 */
function findMatchingRule(
  rules: CompiledRuleSet,
  context: RequestContext,
  exceptionOnly: boolean,
): NetworkRule | null {
  const { url, hostname, documentHostname, resourceType, isThirdParty } = context;
  const urlLower = url.toLowerCase();

  // 1. Domain-anchor rules (O(1) lookup) — check hostname and all parent domains
  let hostToCheck = hostname;
  while (hostToCheck) {
    const anchorRules = rules.domainAnchorMap.get(hostToCheck);
    if (anchorRules) {
      for (const rule of anchorRules) {
        if (rule.isException !== exceptionOnly) continue;
        if (matchesRule(rule, urlLower, hostname, documentHostname, resourceType, isThirdParty)) {
          return rule;
        }
      }
    }
    const dotIdx = hostToCheck.indexOf('.');
    if (dotIdx === -1) break;
    hostToCheck = hostToCheck.slice(dotIdx + 1);
  }

  // 2. Literal substring rules (O(1) lookup by checking if any literal key is in the URL)
  for (const [key, litRules] of rules.literalMap) {
    if (urlLower.includes(key)) {
      for (const rule of litRules) {
        if (rule.isException !== exceptionOnly) continue;
        if (matchesRule(rule, urlLower, hostname, documentHostname, resourceType, isThirdParty)) {
          return rule;
        }
      }
    }
  }

  // 3. Regex rules (linear scan)
  for (const rule of rules.regexRules) {
    if (rule.isException !== exceptionOnly) continue;
    if (matchesRule(rule, urlLower, hostname, documentHostname, resourceType, isThirdParty)) {
      return rule;
    }
  }

  return null;
}

/**
 * Check if a single rule matches the request context.
 */
function matchesRule(
  rule: NetworkRule,
  urlLower: string,
  hostname: string,
  documentHostname: string,
  resourceType: string | ResourceType,
  isThirdParty: boolean,
): boolean {
  // Pattern matching
  if (!matchesPattern(rule, urlLower, hostname)) {
    return false;
  }

  // Third-party filter
  if (rule.thirdParty !== null) {
    if (rule.thirdParty && !isThirdParty) return false;
    if (!rule.thirdParty && isThirdParty) return false;
  }

  // Resource type filter
  if (rule.resourceTypes && rule.resourceTypes.length > 0) {
    if (!rule.resourceTypes.includes(resourceType as ResourceType)) {
      return false;
    }
  }

  // Domain option filter
  if (rule.domainOption && rule.domainOption.length > 0) {
    if (!rule.domainOption.some(d => documentHostname === d || documentHostname.endsWith('.' + d))) {
      return false;
    }
  }
  if (rule.domainException && rule.domainException.length > 0) {
    if (rule.domainException.some(d => documentHostname === d || documentHostname.endsWith('.' + d))) {
      return false;
    }
  }

  return true;
}

/**
 * Check if the URL matches the rule's pattern.
 */
function matchesPattern(rule: NetworkRule, urlLower: string, hostname: string): boolean {
  switch (rule.matchType) {
    case 'domain-anchor': {
      // Match if the URL's hostname ends with the anchor host
      if (!rule.anchorHost) return false;
      const hostMatch = hostname === rule.anchorHost || hostname.endsWith('.' + rule.anchorHost);
      if (!hostMatch) return false;
      // If the rule includes a path, the URL must also contain that path
      if (rule.anchorPath && !urlLower.includes(rule.anchorPath)) return false;
      return true;
    }
    case 'literal': {
      return urlLower.includes(rule.pattern.toLowerCase());
    }
    case 'regex':
    case 'start-anchor':
    case 'end-anchor': {
      if (!rule.regex) return false;
      rule.regex.lastIndex = 0;
      return rule.regex.test(urlLower);
    }
    default:
      return false;
  }
}
