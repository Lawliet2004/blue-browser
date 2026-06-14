import { describe, it, expect, beforeAll, vi } from 'vitest';
import type { SearchEngine } from '@shared/settings-types';
import { resolveInputClient, DangerousSchemeError } from './resolveInput';

describe('resolveInputClient', () => {
  const google: SearchEngine = {
    id: 'google',
    name: 'Google',
    url: 'https://www.google.com/search?q=%s',
    keyword: 'google.com',
    builtin: true,
  };

  const duckduckgo: SearchEngine = {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    url: 'https://duckduckgo.com/?q=',
    keyword: 'duckduckgo.com',
    builtin: true,
  };

  beforeAll(() => {
    (global as any).window = global.window || {};
    (global.window as any).bridge = {
      platform: 'win32',
    };
  });

  it('resolves valid URL inputs directly', () => {
    expect(resolveInputClient('example.com', google)).toBe('https://example.com');
    expect(resolveInputClient('https://github.com/trending', google)).toBe('https://github.com/trending');
    expect(resolveInputClient('localhost:8080', google)).toBe('http://localhost:8080');
    expect(resolveInputClient('chrome://settings', google)).toBe('chrome://settings');
  });

  it('throws DangerousSchemeError for malicious/unsafe URLs', () => {
    expect(() => resolveInputClient('javascript:alert(1)', google)).toThrow(DangerousSchemeError);
    expect(() => resolveInputClient('data:text/html,hack', google)).toThrow(DangerousSchemeError);
    expect(() => resolveInputClient('file:///etc/passwd', google)).toThrow(DangerousSchemeError);
  });

  it('resolves exact terminal command aliases', () => {
    // Windows terminal alias (cmd)
    expect(resolveInputClient('cmd', google)).toBe('chrome://terminal?shell=cmd');
    
    // Custom platform test
    (window as any).bridge.platform = 'linux';
    expect(resolveInputClient('bash', google)).toBe('chrome://terminal?shell=bash');
    expect(resolveInputClient('cmd', google)).toBe('https://www.google.com/search?q=cmd'); // Not valid on linux
  });

  it('falls back to search query for non-URL text', () => {
    // Search engine with %s placeholder
    expect(resolveInputClient('what is a black hole', google)).toBe('https://www.google.com/search?q=what%20is%20a%20black%20hole');

    // Search engine with append behavior
    expect(resolveInputClient('space travel', duckduckgo)).toBe('https://duckduckgo.com/?q=space%20travel');
  });
});
