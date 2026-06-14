/**
 * Filter list manager: manages built-in and custom filter lists,
 * handles loading, and provides update support.
 */

import type { AdblockEngine } from './adblock-engine';

export interface FilterList {
  id: string;
  name: string;
  url?: string;
  enabled: boolean;
  ruleCount: number;
  lastUpdated: number;
  isBuiltIn: boolean;
}

export const QUICK_BLOCK_RULES = `
! Quick block rules - essential trackers and ads
||doubleclick.net^
||google-analytics.com^
||googletagmanager.com^
||facebook.net^
||adnxs.com^
||adsrvr.org^
||amazon-adsystem.com^
`;

export const BUILTIN_FILTER_LISTS: FilterList[] = [
  {
    id: 'builtin-domains',
    name: 'Built-in Domain Blocklist',
    enabled: true,
    ruleCount: 0,
    lastUpdated: Date.now(),
    isBuiltIn: true,
  },
  {
    id: 'builtin-extended',
    name: 'Extended Ad Rules',
    enabled: true,
    ruleCount: 0,
    lastUpdated: Date.now(),
    isBuiltIn: true,
  },
  {
    id: 'builtin-cosmetic',
    name: 'Cosmetic Filters',
    enabled: true,
    ruleCount: 0,
    lastUpdated: Date.now(),
    isBuiltIn: true,
  },
  {
    id: 'builtin-tracking',
    name: 'Tracking Protection',
    enabled: true,
    ruleCount: 0,
    lastUpdated: Date.now(),
    isBuiltIn: true,
  },
];

export async function fetchFilterList(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    return await resp.text();
  } catch {
    return null;
  }
}

export class FilterListManager {
  private lists: Map<string, FilterList> = new Map();
  private engine: AdblockEngine;

  constructor(engine: AdblockEngine) {
    this.engine = engine;
    for (const list of BUILTIN_FILTER_LISTS) {
      this.lists.set(list.id, { ...list });
    }
  }

  loadBuiltInLists(): void {
    // For simplicity, we just use the engine's update method or direct calls
    // But since AdblockEngine doesn't have loadFilterList, we use addFilterList
    for (const list of BUILTIN_FILTER_LISTS) {
        this.engine.addFilterList(list);
    }
  }

  getLists(): FilterList[] {
    return Array.from(this.lists.values());
  }

  toggleList(id: string, enabled: boolean): void {
    const list = this.lists.get(id);
    if (list) {
      list.enabled = enabled;
      this.engine.setFilterListEnabled(id, enabled);
    }
  }
}
