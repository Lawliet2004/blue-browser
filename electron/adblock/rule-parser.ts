/**
 * Ad-block rule parser supporting a practical subset of EasyList/uBlock-style syntax.
 *
 * Supported rule types:
 *   - Basic URL pattern rules: ||domain^, |https://, *pattern*
 *   - Domain anchor rules: ||example.com^
 *   - Path rules: /path/*
 *   - Options: domain=, third-party, image, script, stylesheet, xmlhttprequest,
 *     popup, document, ~domain (exception), important
 *   - Cosmetic filters: ##.selector, #@#.selector (exception)
 *   - Comments: ! and [Adblock]
 *
 * NOT supported (gracefully skipped):
 *   - HTML filtering (:remove())
 *   - Scriptlet injection (#+js())
 *   - Procedural cosmetic selectors (:has(), :matches-css(), etc.)
 *   - Redirect rules (redirect=)
 *   - CSP injection rules ($csp=)
 *   - Badfilter ($badfilter)
 */

export type RuleKind = 'network' | 'cosmetic' | 'comment' | 'invalid';

export type ResourceType =
  | 'document'
  | 'image'
  | 'stylesheet'
  | 'script'
  | 'font'
  | 'xmlhttprequest'
  | 'subdocument'
  | 'media'
  | 'websocket'
  | 'popup'
  | 'other';

export interface NetworkRule {
  kind: 'network';
  /** Original rule text */
  raw: string;
  /**
   * Pattern after stripping options. May contain * and ^ wildcards,
   * and may start with || (domain anchor) or | (begin/end anchor).
   */
  pattern: string;
  /** True if this is an exception (allow) rule */
  isException: boolean;
  /** True if rule has $important modifier */
  isImportant: boolean;
  /** Parsed $domain= option: only apply when the page's domain matches */
  domainOption: string[] | null;
  /** Parsed $~domain= option: don't apply when the page's domain matches */
  domainException: string[] | null;
  /** Third-party only? */
  thirdParty: boolean | null; // null = apply to both
  /** Resource type filter (null = all types) */
  resourceTypes: ResourceType[] | null;
  /** Match case? */
  matchCase: boolean;
  /**
   * Compiled pattern info:
   *  - 'domain-anchor': starts with ||, match hostname suffix
   *  - 'start-anchor': starts with |, match URL prefix
   *  - 'end-anchor': ends with |, match URL suffix
   *  - 'regex': contains * or ^, needs regex matching
   *  - 'literal': plain substring match
   */
  matchType: 'domain-anchor' | 'start-anchor' | 'end-anchor' | 'regex' | 'literal';
  /** Pre-compiled regex for pattern matching (null for literal/domain-anchor) */
  regex: RegExp | null;
  /** Lowercase hostname for domain-anchor rules */
  anchorHost: string | null;
  /** Path portion for domain-anchor rules that include a path (e.g., ||example.com/allow^) */
  anchorPath: string | null;
}

export interface CosmeticRule {
  kind: 'cosmetic';
  raw: string;
  /** CSS selector to hide */
  selector: string;
  /** Domains this rule applies to (null = all) */
  domains: string[] | null;
  /** Domains excluded from this rule */
  excludeDomains: string[] | null;
  /** True if this is a cosmetic exception (#@#) */
  isException: boolean;
}

export type ParsedRule = NetworkRule | CosmeticRule;

/**
 * Parse a single filter list line into a structured rule.
 */
export function parseRuleLine(line: string): ParsedRule | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Comments: ! and [Adblock] are always comments
  if (trimmed.startsWith('!') || trimmed.startsWith('[Adblock')) {
    return null;
  }

  // Lines starting with # but NOT cosmetic filters (##/#@#) are comments
  if (trimmed.startsWith('#')) {
    if (!trimmed.includes('##')) {
      return null;
    }
  }

  // Cosmetic filter: selector-based hiding
  // Format: domain.com##.selector  OR  ##.selector (global)
  const cosmeticMatch = trimmed.match(/^(.*?)#([@]?)(#.*)$/);
  if (cosmeticMatch) {
    const domainPart = cosmeticMatch[1];
    const isException = cosmeticMatch[2] === '@';
    // Remove the leading '#' from the selector match group
    const selector = cosmeticMatch[3].slice(1);

    // Skip procedural selectors we can't handle
    if (selector.includes(':has(') || selector.includes(':matches-css(') ||
        selector.includes(':xpath(') || selector.includes(':upward(') ||
        selector.includes(':remove(') || selector.includes('+js(')) {
      return null;
    }

    let domains: string[] | null = null;
    let excludeDomains: string[] | null = null;

    if (domainPart) {
      const parts = domainPart.split(',');
      const include: string[] = [];
      const exclude: string[] = [];
      for (const p of parts) {
        const d = p.trim();
        if (d.startsWith('~')) {
          exclude.push(d.slice(1).toLowerCase());
        } else {
          include.push(d.toLowerCase());
        }
      }
      if (include.length > 0) domains = include;
      if (exclude.length > 0) excludeDomains = exclude;
    }

    return {
      kind: 'cosmetic',
      raw: trimmed,
      selector,
      domains,
      excludeDomains,
      isException,
    };
  }

  // Network rule
  return parseNetworkRule(trimmed);
}

function parseNetworkRule(line: string): NetworkRule | null {
  let isException = false;
  let rule = line;

  // Exception rules start with @@
  if (rule.startsWith('@@')) {
    isException = true;
    rule = rule.slice(2);
  }

  // Skip rules with unsupported options
  if (/\$.*(?:badfilter|redirect=|csp=|remove|rewrite=|header=)/i.test(rule)) {
    return null;
  }

  // Split pattern and options
  let pattern: string;
  let optionsStr: string | null = null;
  const lastDollar = rule.lastIndexOf('$');
  if (lastDollar > 0) {
    pattern = rule.slice(0, lastDollar);
    optionsStr = rule.slice(lastDollar + 1);
  } else {
    pattern = rule;
  }

  if (!pattern) return null;

  // Parse options
  let isImportant = false;
  let domainOption: string[] | null = null;
  let domainException: string[] | null = null;
  let thirdParty: boolean | null = null;
  let resourceTypes: ResourceType[] | null = null;
  let matchCase = false;

  if (optionsStr) {
    const opts = optionsStr.split(',');
    for (const opt of opts) {
      const o = opt.trim().toLowerCase();
      if (o === 'important') {
        isImportant = true;
      } else if (o === 'third-party') {
        thirdParty = true;
      } else if (o === 'first-party') {
        thirdParty = false;
      } else if (o === 'match-case') {
        matchCase = true;
      } else if (o.startsWith('domain=')) {
        const domains = o.slice(7).split('|');
        for (const d of domains) {
          if (d.startsWith('~')) {
            if (!domainException) domainException = [];
            domainException.push(d.slice(1).toLowerCase());
          } else {
            if (!domainOption) domainOption = [];
            domainOption.push(d.toLowerCase());
          }
        }
      } else if (isResourceType(o)) {
        if (!resourceTypes) resourceTypes = [];
        resourceTypes.push(o);
      } else if (o.startsWith('~') && isResourceType(o.slice(1))) {
        // Negated resource type — we don't filter on this, skip
      }
    }
  }

  // Determine match type
  let matchType: NetworkRule['matchType'];
  let regex: RegExp | null = null;
  let anchorHost: string | null = null;

  let anchorPath: string | null = null;

  if (pattern.startsWith('||')) {
    matchType = 'domain-anchor';
    // Extract hostname and optional path portions
    const afterAnchor = pattern.slice(2).replace(/\^.*$/, '').toLowerCase();
    const slashIdx = afterAnchor.indexOf('/');
    if (slashIdx >= 0) {
      anchorHost = afterAnchor.slice(0, slashIdx);
      anchorPath = afterAnchor.slice(slashIdx); // includes leading /
    } else {
      anchorHost = afterAnchor;
    }
  } else if (pattern.startsWith('|')) {
    matchType = 'start-anchor';
    const inner = pattern.slice(1);
    regex = patternToRegex(inner, matchCase);
  } else if (pattern.endsWith('|')) {
    matchType = 'end-anchor';
    const inner = pattern.slice(0, -1);
    regex = patternToRegex(inner, matchCase);
  } else if (pattern.includes('*') || pattern.includes('^')) {
    matchType = 'regex';
    regex = patternToRegex(pattern, matchCase);
  } else {
    matchType = 'literal';
  }

  return {
    kind: 'network',
    raw: line,
    pattern,
    isException,
    isImportant,
    domainOption,
    domainException,
    thirdParty,
    resourceTypes,
    matchCase,
    matchType,
    regex,
    anchorHost,
    anchorPath,
  };
}

function isResourceType(s: string): s is ResourceType {
  return ['document', 'image', 'stylesheet', 'script', 'font', 'xmlhttprequest',
    'subdocument', 'media', 'websocket', 'popup', 'other'].includes(s);
}

/**
 * Convert an adblock pattern (with * and ^) to a RegExp.
 *  * = match any characters
 *  ^ = match a separator (anything except alphanumeric, -, ., _)
 */
export function patternToRegex(pattern: string, matchCase: boolean): RegExp {
  let reStr = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') {
      reStr += '.*';
    } else if (ch === '^') {
      reStr += '[^a-zA-Z0-9._\\-]';
    } else if (ch === '|' && i === 0) {
      reStr += '^';
    } else if (ch === '|' && i === pattern.length - 1) {
      reStr += '$';
    } else {
      reStr += escapeRegex(ch);
    }
  }
  return new RegExp(reStr, matchCase ? '' : 'i');
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parse a multi-line filter list string into an array of rules.
 */
export function parseFilterList(text: string): ParsedRule[] {
  const rules: ParsedRule[] = [];
  const lines = text.split('\n');
  for (const line of lines) {
    const rule = parseRuleLine(line);
    if (rule) rules.push(rule);
  }
  return rules;
}
