/**
 * IDN homograph + mixed-script attack detection.
 *
 * Threat: a URL like `аррӏе.com` (Cyrillic а, Cyrillic р, Cherokee letters) renders
 * indistinguishably from `apple.com` in many fonts but resolves to a different host.
 * Phishing kits abuse this regularly.
 *
 * Defense: when a hostname contains non-ASCII codepoints, we:
 *   1. Run UTS #46 (`tr46`) — detect malformed Unicode that browsers also reject.
 *   2. Detect mixed-script labels — labels mixing characters from incompatible
 *      Unicode scripts (e.g., Latin + Cyrillic in the same label).
 *   3. Force punycode display in the omnibox so the user sees `xn--80ak6aa92e.com`
 *      rather than the spoofed glyphs.
 *
 * Reference: Chromium's IDN safety logic
 *   https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/url_formatter/spoof_checks/
 */

import { toASCII, toUnicode } from 'tr46';

/**
 * Unicode script of a code point, simplified to those that matter for spoofing.
 * Source: Unicode Technical Report #36 highly-restrictive set.
 */
function scriptOf(cp: number): string {
  // Latin (basic + Latin-1 supplement + extended)
  if (
    (cp >= 0x0041 && cp <= 0x005a) ||
    (cp >= 0x0061 && cp <= 0x007a) ||
    (cp >= 0x00c0 && cp <= 0x024f) ||
    (cp >= 0x1e00 && cp <= 0x1eff)
  ) return 'Latin';
  // Cyrillic
  if ((cp >= 0x0400 && cp <= 0x04ff) || (cp >= 0x0500 && cp <= 0x052f)) return 'Cyrillic';
  // Greek
  if (cp >= 0x0370 && cp <= 0x03ff) return 'Greek';
  // Hebrew
  if (cp >= 0x0590 && cp <= 0x05ff) return 'Hebrew';
  // Arabic
  if (cp >= 0x0600 && cp <= 0x06ff) return 'Arabic';
  // Han (CJK Unified Ideographs)
  if (cp >= 0x4e00 && cp <= 0x9fff) return 'Han';
  // Hiragana
  if (cp >= 0x3040 && cp <= 0x309f) return 'Hiragana';
  // Katakana
  if (cp >= 0x30a0 && cp <= 0x30ff) return 'Katakana';
  // Hangul
  if ((cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0x1100 && cp <= 0x11ff)) return 'Hangul';
  // Cherokee — common spoofing source (looks Latin)
  if (cp >= 0x13a0 && cp <= 0x13ff) return 'Cherokee';
  // Digits 0-9 — script-neutral, allowed in any label
  if (cp >= 0x0030 && cp <= 0x0039) return 'Common';
  // Hyphen, dot — neutral
  if (cp === 0x002d || cp === 0x002e) return 'Common';
  return 'Other';
}

/**
 * Compatible-script combinations (per UTR #36 §5.2).
 * A label may legitimately mix Latin with Han (Japanese romaji), etc.
 */
const COMPATIBLE_GROUPS: Set<string>[] = [
  new Set(['Latin', 'Han', 'Hiragana', 'Katakana']), // Japanese
  new Set(['Latin', 'Han', 'Hangul']), // Korean / Latin
];

function isCompatibleSet(scripts: Set<string>): boolean {
  // Common is always allowed; remove from check
  const filtered = new Set(Array.from(scripts).filter((s) => s !== 'Common'));
  if (filtered.size <= 1) return true;
  for (const group of COMPATIBLE_GROUPS) {
    if (Array.from(filtered).every((s) => group.has(s))) return true;
  }
  return false;
}

export interface IdnAnalysis {
  /** ASCII (punycode) form, e.g. "xn--80ak6aa92e.com" */
  ascii: string;
  /** Unicode form, e.g. "аррӏе.com" */
  unicode: string;
  /** True if hostname contains non-ASCII codepoints */
  isIDN: boolean;
  /** True if any label mixes incompatible scripts (likely spoof) */
  mixedScript: boolean;
  /** Set of scripts detected per label */
  scripts: string[];
  /** True if UTS #46 conversion failed (invalid IDN) */
  invalid: boolean;
}

/**
 * Analyze a hostname for IDN spoofing risk.
 * Pass JUST the hostname (no scheme, port, path).
 */
export function analyzeHost(hostname: string): IdnAnalysis {
  if (!hostname) {
    return { ascii: '', unicode: '', isIDN: false, mixedScript: false, scripts: [], invalid: false };
  }

  let ascii: string;
  let unicode: string;
  let invalid = false;
  try {
    const a = toASCII(hostname, { processingOption: 'nontransitional' });
    ascii = a ?? hostname;
    const u = toUnicode(ascii, { processingOption: 'nontransitional' });
    unicode = u?.domain ?? hostname;
  } catch {
    ascii = hostname;
    unicode = hostname;
    invalid = true;
  }

  const isIDN = /[^\x00-\x7F]/.test(unicode) || ascii.includes('xn--');

  // Per-label script analysis on the unicode form
  const scripts = new Set<string>();
  let mixed = false;
  for (const label of unicode.split('.')) {
    const labelScripts = new Set<string>();
    for (const ch of label) {
      const cp = ch.codePointAt(0);
      if (cp == null) continue;
      const s = scriptOf(cp);
      labelScripts.add(s);
      scripts.add(s);
    }
    if (!isCompatibleSet(labelScripts)) mixed = true;
  }

  return {
    ascii,
    unicode,
    isIDN,
    mixedScript: mixed,
    scripts: Array.from(scripts),
    invalid,
  };
}

/**
 * Decide what to display in the omnibox.
 * - Plain ASCII → Unicode form (just the URL).
 * - IDN with safe single script → Unicode form.
 * - IDN with mixed/suspicious scripts → punycode form (xn--...) + warning flag.
 * - Invalid IDN → punycode form.
 */
export function safeDisplayHost(hostname: string): { display: string; warn: boolean } {
  const a = analyzeHost(hostname);
  const dangerous = a.mixedScript || a.invalid;
  return {
    display: dangerous ? a.ascii : a.unicode,
    warn: dangerous,
  };
}
