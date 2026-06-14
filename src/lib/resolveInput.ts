import { isLikelyUrl, normalizeUrl, hasDangerousScheme } from './url';
import { resolveTerminalAlias } from '@shared/terminal-aliases';
import type { SearchEngine } from '@shared/settings-types';

export class DangerousSchemeError extends Error {
  constructor() {
    super('That URL scheme is not allowed.');
    this.name = 'DangerousSchemeError';
  }
}

/**
 * Resolve omnibox input into a URL.
 *  - Dangerous schemes (`javascript:`, `data:`, etc.) → throws.
 *  - Terminal alias (e.g. `cmd`, `pwsh`, `bash`) → chrome://terminal?shell=…
 *  - URL-shaped input → normalized URL.
 *  - Anything else → search query against the configured engine.
 *
 * Callers should catch DangerousSchemeError and surface a UI hint rather
 * than navigating.
 */
export function resolveInputClient(input: string, engine: SearchEngine): string {
  const trimmed = input.trim();
  if (hasDangerousScheme(trimmed)) {
    throw new DangerousSchemeError();
  }
  // Terminal aliases — exact-token match, intercepted before the URL check.
  const platform = (typeof window !== 'undefined' && window.bridge?.platform) || 'win32';
  const aliasUrl = resolveTerminalAlias(trimmed, platform as NodeJS.Platform);
  if (aliasUrl) return aliasUrl;

  // Search Engine Keywords (e.g. "y cat videos" -> YouTube search)
  const keywordMatch = trimmed.match(/^([a-z0-9]+)\s+(.+)$/i);
  if (keywordMatch) {
    const kw = keywordMatch[1].toLowerCase();
    const query = keywordMatch[2];
    
    const aliases: Record<string, string> = {
      'y': 'https://www.youtube.com/results?search_query=%s',
      'w': 'https://en.wikipedia.org/wiki/Special:Search?search=%s',
      'g': 'https://www.google.com/search?q=%s',
      'b': 'https://www.bing.com/search?q=%s',
      'ddg': 'https://duckduckgo.com/?q=%s',
      'a': 'https://www.amazon.com/s?k=%s',
      'r': 'https://www.reddit.com/search/?q=%s',
      'gh': 'https://github.com/search?q=%s',
      'so': 'https://stackoverflow.com/search?q=%s'
    };

    if (aliases[kw]) {
      return aliases[kw].replace('%s', encodeURIComponent(query));
    }
  }

  if (isLikelyUrl(trimmed)) return normalizeUrl(trimmed);
  const q = encodeURIComponent(trimmed);
  if (engine.url.includes('%s')) return engine.url.replace('%s', q);
  return engine.url + q;
}
