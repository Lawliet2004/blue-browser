/**
 * Maps short omnibox aliases to chrome://terminal URLs with the right shell.
 * Typing one of these tokens by itself in the omnibox opens a terminal tab.
 *
 * Match is case-insensitive but exact-token: `cmd` matches, `cmd help` does not.
 * This avoids hijacking legitimate web searches that contain these words.
 */
export interface TerminalAlias {
  /** Lowercase exact-match token. */
  token: string;
  /** Resulting URL. */
  url: string;
  /** Friendly label used in suggestions. */
  label: string;
  /** Platforms where this alias is available. `null` = all platforms. */
  platforms?: NodeJS.Platform[];
}

export const TERMINAL_ALIASES: TerminalAlias[] = [
  // Generic
  { token: 'terminal', url: 'chrome://terminal', label: 'Open Terminal' },
  { token: 'term', url: 'chrome://terminal', label: 'Open Terminal' },
  // Windows
  { token: 'cmd', url: 'chrome://terminal?shell=cmd', label: 'Open Command Prompt', platforms: ['win32'] },
  { token: 'powershell', url: 'chrome://terminal?shell=powershell', label: 'Open PowerShell' },
  { token: 'pwsh', url: 'chrome://terminal?shell=powershell', label: 'Open PowerShell' },
  // Unix-like
  { token: 'bash', url: 'chrome://terminal?shell=bash', label: 'Open Bash' },
  { token: 'sh', url: 'chrome://terminal?shell=bash', label: 'Open Shell', platforms: ['linux', 'darwin'] },
  { token: 'zsh', url: 'chrome://terminal?shell=bash', label: 'Open Shell', platforms: ['linux', 'darwin'] },
];

/**
 * If `input` matches a known terminal alias on this platform, return the URL.
 * Otherwise return `null`.
 */
export function resolveTerminalAlias(input: string, platform: NodeJS.Platform): string | null {
  const t = input.trim().toLowerCase();
  if (!t) return null;
  const alias = TERMINAL_ALIASES.find(
    (a) => a.token === t && (!a.platforms || a.platforms.includes(platform)),
  );
  return alias ? alias.url : null;
}

/**
 * Aliases whose token starts with `prefix`. Used to surface "Open Command Prompt"
 * style suggestions in the omnibox as the user types.
 */
export function matchTerminalAliasesByPrefix(prefix: string, platform: NodeJS.Platform): TerminalAlias[] {
  const p = prefix.trim().toLowerCase();
  if (!p) return [];
  return TERMINAL_ALIASES.filter(
    (a) => a.token.startsWith(p) && (!a.platforms || a.platforms.includes(platform)),
  );
}
