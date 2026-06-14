import { describe, it, expect, beforeEach, vi } from 'vitest';
import { checkApiCompatibility } from './extension-runtime';

// Mock electron
vi.mock('electron', () => ({
  session: {
    defaultSession: {
      loadExtension: vi.fn().mockResolvedValue({ id: 'test-ext', name: 'Test', manifest: {} }),
      removeExtension: vi.fn(),
      getAllExtensions: vi.fn().mockReturnValue([]),
    },
  },
  BrowserWindow: vi.fn().mockImplementation(() => ({
    loadFile: vi.fn().mockResolvedValue(undefined),
    loadURL: vi.fn().mockResolvedValue(undefined),
    close: vi.fn(),
    isDestroyed: vi.fn().mockReturnValue(false),
    webContents: { id: 1, isDestroyed: vi.fn().mockReturnValue(false), executeJavaScript: vi.fn().mockResolvedValue(undefined) },
  })),
}));

vi.mock('../db/database', () => ({
  getDb: vi.fn().mockReturnValue({
    prepare: vi.fn().mockReturnValue({
      get: vi.fn(),
      all: vi.fn().mockReturnValue([]),
      run: vi.fn(),
    }),
  }),
}));

vi.mock('../db/extensions', () => ({
  getAllExtensionsFromDb: vi.fn().mockReturnValue([]),
  addExtensionEntry: vi.fn(),
  removeExtensionEntry: vi.fn(),
  setExtensionEnabledInDb: vi.fn(),
}));

describe('checkApiCompatibility', () => {
  it('identifies supported APIs', () => {
    const manifest = {
      manifest_version: 3,
      permissions: ['tabs', 'storage', 'webNavigation'],
    };
    const result = checkApiCompatibility(manifest);
    expect(result.supported).toContain('tabs');
    expect(result.supported).toContain('storage');
    expect(result.supported).toContain('webNavigation');
    expect(result.unsupported).toHaveLength(0);
  });

  it('identifies unsupported APIs', () => {
    const manifest = {
      manifest_version: 3,
      permissions: ['nativeMessaging', 'sidePanel', 'offscreen'],
    };
    const result = checkApiCompatibility(manifest);
    expect(result.unsupported).toContain('nativeMessaging');
    expect(result.unsupported).toContain('sidePanel');
    expect(result.unsupported).toContain('offscreen');
  });

  it('warns about MV3 service worker limitations', () => {
    const manifest = {
      manifest_version: 3,
      background: { service_worker: 'background.js' },
      permissions: [],
    };
    const result = checkApiCompatibility(manifest);
    expect(result.warnings.some(w => w.includes('Service worker'))).toBe(true);
  });

  it('warns about declarativeNetRequest', () => {
    const manifest = {
      manifest_version: 3,
      declarative_net_request: { rule_resources: [] },
      permissions: [],
    };
    const result = checkApiCompatibility(manifest);
    expect(result.warnings.some(w => w.includes('declarativeNetRequest'))).toBe(true);
  });

  it('warns about relaxed CSP', () => {
    const manifest = {
      manifest_version: 3,
      content_security_policy: { extension_pages: "script-src 'self' 'unsafe-eval'" },
      permissions: [],
    };
    const result = checkApiCompatibility(manifest);
    expect(result.warnings.some(w => w.includes('relaxed CSP'))).toBe(true);
  });

  it('handles string CSP format', () => {
    const manifest = {
      manifest_version: 2,
      content_security_policy: "script-src 'self' 'unsafe-inline'",
      permissions: [],
    };
    const result = checkApiCompatibility(manifest);
    expect(result.warnings.some(w => w.includes('relaxed CSP'))).toBe(true);
  });

  it('handles empty manifest gracefully', () => {
    const result = checkApiCompatibility({});
    expect(result.supported).toHaveLength(0);
    expect(result.unsupported).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
  });

  it('handles permission objects with id field', () => {
    const manifest = {
      manifest_version: 3,
      permissions: [{ id: 'tabs' }, { id: 'storage' }],
    };
    const result = checkApiCompatibility(manifest);
    expect(result.supported).toContain('tabs');
    expect(result.supported).toContain('storage');
  });
});
