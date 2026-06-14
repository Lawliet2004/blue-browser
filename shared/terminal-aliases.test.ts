import { describe, it, expect } from 'vitest';
import { resolveTerminalAlias, matchTerminalAliasesByPrefix, TERMINAL_ALIASES } from './terminal-aliases';

describe('resolveTerminalAlias', () => {
  it('resolves generic terminal alias', () => {
    expect(resolveTerminalAlias('terminal', 'win32')).toBe('chrome://terminal');
    expect(resolveTerminalAlias('term', 'linux')).toBe('chrome://terminal');
  });

  it('resolves platform-specific aliases', () => {
    expect(resolveTerminalAlias('cmd', 'win32')).toBe('chrome://terminal?shell=cmd');
    expect(resolveTerminalAlias('cmd', 'linux')).toBeNull();
    expect(resolveTerminalAlias('bash', 'linux')).toBe('chrome://terminal?shell=bash');
    expect(resolveTerminalAlias('bash', 'win32')).toBe('chrome://terminal?shell=bash');
  });

  it('is case-insensitive', () => {
    expect(resolveTerminalAlias('CMD', 'win32')).toBe('chrome://terminal?shell=cmd');
    expect(resolveTerminalAlias('PowerShell', 'win32')).toBe('chrome://terminal?shell=powershell');
  });

  it('requires exact match', () => {
    expect(resolveTerminalAlias('cmd help', 'win32')).toBeNull();
    expect(resolveTerminalAlias('ter', 'win32')).toBeNull();
  });

  it('returns null for empty', () => {
    expect(resolveTerminalAlias('', 'win32')).toBeNull();
    expect(resolveTerminalAlias('  ', 'win32')).toBeNull();
  });
});

describe('matchTerminalAliasesByPrefix', () => {
  it('finds aliases matching prefix', () => {
    const matches = matchTerminalAliasesByPrefix('cm', 'win32');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].token).toBe('cmd');
  });

  it('respects platform', () => {
    const winMatches = matchTerminalAliasesByPrefix('cm', 'win32');
    const linuxMatches = matchTerminalAliasesByPrefix('cm', 'linux');
    expect(winMatches.length).toBeGreaterThan(0);
    expect(linuxMatches.length).toBe(0);
  });

  it('returns empty for non-matching prefix', () => {
    expect(matchTerminalAliasesByPrefix('zzz', 'win32')).toHaveLength(0);
  });
});

describe('TERMINAL_ALIASES list', () => {
  it('has all required fields', () => {
    for (const alias of TERMINAL_ALIASES) {
      expect(alias.token).toBeTruthy();
      expect(alias.url).toMatch(/^chrome:\/\/terminal/);
      expect(alias.label).toBeTruthy();
    }
  });
});
