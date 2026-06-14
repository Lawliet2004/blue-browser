/**
 * Main Adblock Engine — orchestrates rule parsing, compilation,
 * request evaluation, cosmetic filtering, and diagnostics.
 *
 * This is the single entry point for the ad-blocking system.
 * It replaces the hardcoded domain Set that was in session-policy.ts.
 */

import { parseFilterList, type ParsedRule, type NetworkRule } from './rule-parser';
import { compileRules, mergeRuleSets, type CompiledRuleSet } from './rule-compiler';
import { evaluateRequest, type RequestContext, type EvaluationResult } from './request-evaluator';
import { getCosmeticFilters, clearCosmeticCache, type CosmeticFilterResult } from './cosmetic-filter';
import { QUICK_BLOCK_RULES, BUILTIN_FILTER_LISTS, fetchFilterList, type FilterList } from './filter-lists';

/** Blocking mode affects strictness */
export type BlockingMode = 'basic' | 'standard' | 'aggressive';

export interface AdblockDiagnostics {
  /** Total rules currently loaded */
  totalRules: number;
  /** Number of network rules */
  networkRules: number;
  /** Number of cosmetic rules */
  cosmeticRules: number;
  /** Total network blocks since last reset */
  totalBlocked: number;
  /** Top blocked domains with counts */
  topDomains: Array<{ domain: string; count: number }>;
  /** Per-tab block counts */
  tabBlockCounts: Map<number, number>;
  /** Rule set stats */
  ruleStats: CompiledRuleSet['stats'];
  /** Active filter lists */
  filterLists: FilterList[];
  /** Blocking mode */
  blockingMode: BlockingMode;
  /** Cosmetic filter stats */
  cosmeticStats: { totalSelectors: number; domainsCached: number };
  /** Last rule update timestamp */
  lastRuleUpdate: number;
}

interface BlockedEntry {
  url: string;
  hostname: string;
  rule: NetworkRule | null;
  timestamp: number;
}

export class AdblockEngine {
  private compiledRules: CompiledRuleSet | null = null;
  private filterLists: FilterList[];
  private blockingMode: BlockingMode = 'standard';
  private blockedLog: BlockedEntry[] = [];
  private blockedDomains = new Map<string, number>();
  private tabBlockCounts = new Map<number, number>();
  private siteAllowlist = new Map<string, Set<string>>(); // profileId → Set<origin>
  private lastRuleUpdate = 0;
  private updateTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.filterLists = [...BUILTIN_FILTER_LISTS];
  }

  /**
   * Initialize the engine: parse the built-in quick rules and start update timer.
   */
  async initialize(): Promise<void> {
    console.log('[adblock] Initializing engine...');

    // Parse built-in quick rules immediately
    const quickRules = parseFilterList(QUICK_BLOCK_RULES);
    this.compiledRules = compileRules(quickRules);
    this.lastRuleUpdate = Date.now();

    console.log(`[adblock] Built-in rules loaded: ${this.compiledRules.stats.networkRules} network, ${this.compiledRules.stats.cosmeticRules} cosmetic`);

    // Try to fetch and merge remote lists in the background
    this.updateFilterLists().catch(err => {
      console.warn('[adblock] Background filter list update failed:', err);
    });

    // Update filter lists every 4 hours
    this.updateTimer = setInterval(() => {
      this.updateFilterLists().catch(() => {});
    }, 4 * 60 * 60 * 1000);
  }

  /**
   * Shut down the engine: clear timers and caches.
   */
  shutdown(): void {
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }
    clearCosmeticCache();
  }

  /**
   * Set the blocking mode.
   */
  setBlockingMode(mode: BlockingMode): void {
    this.blockingMode = mode;
    clearCosmeticCache();
  }

  getBlockingMode(): BlockingMode {
    return this.blockingMode;
  }

  /**
   * Add a site to the allowlist (disables ad blocking for that origin).
   */
  addSiteAllowlist(profileId: string, origin: string): void {
    let list = this.siteAllowlist.get(profileId);
    if (!list) {
      list = new Set();
      this.siteAllowlist.set(profileId, list);
    }
    list.add(origin.toLowerCase());
  }

  /**
   * Remove a site from the allowlist.
   */
  removeSiteAllowlist(profileId: string, origin: string): void {
    const list = this.siteAllowlist.get(profileId);
    if (list) {
      list.delete(origin.toLowerCase());
    }
  }

  /**
   * Check if a site is in the allowlist.
   */
  isSiteAllowlisted(profileId: string, origin: string): boolean {
    const list = this.siteAllowlist.get(profileId);
    return list ? list.has(origin.toLowerCase()) : false;
  }

  /**
   * Evaluate a network request against the rules.
   * Returns whether the request should be blocked.
   */
  evaluate(profileId: string, context: RequestContext): EvaluationResult {
    if (!this.compiledRules) {
      return { blocked: false, isException: false, matchedRule: null, evalTimeUs: 0 };
    }

    // Check site allowlist
    if (this.isSiteAllowlisted(profileId, context.documentHostname)) {
      return { blocked: false, isException: false, matchedRule: null, evalTimeUs: 0 };
    }

    // In basic mode, only block known trackers/ads (domain-anchor rules)
    // In standard mode, use all rules
    // In aggressive mode, use all rules and block more resource types
    const result = evaluateRequest(this.compiledRules, context);

    if (result.blocked && result.matchedRule) {
      this.logBlock(context.url, context.hostname, result.matchedRule);
    }

    return result;
  }

  /**
   * Get cosmetic filter CSS for a given hostname.
   */
  getCosmeticCss(hostname: string): CosmeticFilterResult {
    if (!this.compiledRules) {
      return { css: '', selectorCount: 0, matchedDomains: [] };
    }
    return getCosmeticFilters(this.compiledRules, hostname);
  }

  /**
   * Update filter lists from remote URLs.
   */
  async updateFilterLists(): Promise<void> {
    console.log('[adblock] Updating filter lists...');
    const allRules: ParsedRule[] = [];

    // Always include quick rules
    allRules.push(...parseFilterList(QUICK_BLOCK_RULES));

    // Fetch enabled remote lists
    for (const list of this.filterLists) {
      if (!list.enabled || !list.url) continue;

      const text = await fetchFilterList(list.url);
      if (text) {
        const rules = parseFilterList(text);
        list.ruleCount = rules.length;
        list.lastUpdated = Date.now();
        allRules.push(...rules);
        console.log(`[adblock] Fetched ${rules.length} rules from ${list.name}`);
      }
    }

    // Compile all rules
    this.compiledRules = compileRules(allRules);
    this.lastRuleUpdate = Date.now();
    clearCosmeticCache();

    console.log(`[adblock] Total compiled: ${this.compiledRules.stats.networkRules} network, ${this.compiledRules.stats.cosmeticRules} cosmetic, ${this.compiledRules.stats.exceptionRules} exceptions`);
  }

  /**
   * Add a custom filter list.
   */
  addFilterList(list: FilterList): void {
    this.filterLists.push(list);
  }

  /**
   * Remove a filter list by ID.
   */
  removeFilterList(id: string): void {
    this.filterLists = this.filterLists.filter(l => l.id !== id);
  }

  /**
   * Enable/disable a filter list.
   */
  setFilterListEnabled(id: string, enabled: boolean): void {
    const list = this.filterLists.find(l => l.id === id);
    if (list) {
      list.enabled = enabled;
    }
  }

  /**
   * Get all filter lists.
   */
  getFilterLists(): FilterList[] {
    return this.filterLists;
  }

  /**
   * Log a blocked request.
   */
  private logBlock(url: string, hostname: string, rule: NetworkRule | null): void {
    this.blockedLog.push({ url, hostname, rule, timestamp: Date.now() });

    // Keep log bounded
    if (this.blockedLog.length > 10000) {
      this.blockedLog = this.blockedLog.slice(-5000);
    }

    // Update domain counts
    const count = this.blockedDomains.get(hostname) || 0;
    this.blockedDomains.set(hostname, count + 1);
  }

  /**
   * Increment the block count for a specific tab.
   */
  incrementTabBlockCount(tabId: number): void {
    const count = this.tabBlockCounts.get(tabId) || 0;
    this.tabBlockCounts.set(tabId, count + 1);
  }

  /**
   * Get the block count for a specific tab.
   */
  getTabBlockCount(tabId: number): number {
    return this.tabBlockCounts.get(tabId) || 0;
  }

  /**
   * Clear the block count for a specific tab.
   */
  clearTabBlockCount(tabId: number): void {
    this.tabBlockCounts.delete(tabId);
  }

  /**
   * Get diagnostic information.
   */
  getDiagnostics(): AdblockDiagnostics {
    const topDomains = Array.from(this.blockedDomains.entries())
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    const stats = this.compiledRules?.stats || {
      networkRules: 0, cosmeticRules: 0, exceptionRules: 0,
      domainAnchored: 0, literal: 0, regex: 0,
    };

    return {
      totalRules: stats.networkRules + stats.cosmeticRules,
      networkRules: stats.networkRules,
      cosmeticRules: stats.cosmeticRules,
      totalBlocked: this.blockedLog.length,
      topDomains,
      tabBlockCounts: new Map(this.tabBlockCounts),
      ruleStats: stats,
      filterLists: this.filterLists,
      blockingMode: this.blockingMode,
      cosmeticStats: {
        totalSelectors: stats.cosmeticRules,
        domainsCached: 0, // would need to expose from cosmetic module
      },
      lastRuleUpdate: this.lastRuleUpdate,
    };
  }

  /**
   * Reset diagnostics counters.
   */
  resetDiagnostics(): void {
    this.blockedLog = [];
    this.blockedDomains.clear();
    this.tabBlockCounts.clear();
  }

  /**
   * Get recent blocked requests (for diagnostics UI).
   */
  getRecentBlocked(count: number = 50): BlockedEntry[] {
    return this.blockedLog.slice(-count);
  }
}

// Singleton instance
let engineInstance: AdblockEngine | null = null;

export function getAdblockEngine(): AdblockEngine {
  if (!engineInstance) {
    engineInstance = new AdblockEngine();
  }
  return engineInstance;
}
