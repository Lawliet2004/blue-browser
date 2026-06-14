/**
 * Adblock engine module — public API surface.
 */
export { AdblockEngine, getAdblockEngine } from './adblock-engine';
export type { BlockingMode, AdblockDiagnostics } from './adblock-engine';
export { parseFilterList, parseRuleLine } from './rule-parser';
export type { ParsedRule, NetworkRule, CosmeticRule, ResourceType } from './rule-parser';
export { compileRules, mergeRuleSets } from './rule-compiler';
export type { CompiledRuleSet } from './rule-compiler';
export { evaluateRequest } from './request-evaluator';
export type { RequestContext, EvaluationResult } from './request-evaluator';
export { getCosmeticFilters, clearCosmeticCache } from './cosmetic-filter';
export type { CosmeticFilterResult } from './cosmetic-filter';
export { QUICK_BLOCK_RULES, BUILTIN_FILTER_LISTS, fetchFilterList } from './filter-lists';
export type { FilterList } from './filter-lists';
