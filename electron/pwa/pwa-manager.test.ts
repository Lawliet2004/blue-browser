import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PwaManager } from './pwa-manager';

vi.mock('electron', () => ({
  app: { getPath: vi.fn().mockReturnValue('/tmp/test') },
  BrowserWindow: vi.fn().mockImplementation(() => ({
    loadURL: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    webContents: { id: 1 },
  })),
  session: { defaultSession: {} },
  nativeImage: { createFromBuffer: vi.fn() },
}));

vi.mock('../db/database', () => ({
  getDb: vi.fn().mockReturnValue({
    exec: vi.fn(),
    prepare: vi.fn().mockReturnValue({
      get: vi.fn(),
      all: vi.fn().mockReturnValue([]),
      run: vi.fn(),
    }),
  }),
}));

vi.mock('node:fs', () => ({
  default: {
    existsSync: vi.fn().mockReturnValue(true),
    mkdirSync: vi.fn(),
    writeFileSync: vi.fn(),
    unlinkSync: vi.fn(),
  },
}));

describe('PwaManager', () => {
  let manager: PwaManager;

  beforeEach(() => {
    manager = new PwaManager('test');
  });

  describe('manifest parsing', () => {
    it('generates correct ID from origin and start URL', () => {
      // Access private method through any cast
      const id = (manager as any).generateId('https://example.com', '/app');
      expect(id).toMatch(/^pwa_/);
      expect(typeof id).toBe('string');
    });
  });

  describe('PWA lifecycle', () => {
    it('returns empty list when no PWAs installed', () => {
      const pwas = manager.getAll();
      expect(pwas).toEqual([]);
    });

    it('returns null for non-existent PWA', () => {
      const pwa = manager.get('non-existent');
      expect(pwa).toBeNull();
    });

    it('returns null when launching non-existent PWA', async () => {
      const win = await manager.launch('non-existent');
      expect(win).toBeNull();
    });

    it('returns false when uninstalling non-existent PWA', async () => {
      const result = await manager.uninstall('non-existent');
      expect(result).toBe(false);
    });
  });

  describe('PWA discovery', () => {
    it('finds no PWA for unmatched URL', () => {
      const pwa = manager.findPwaForUrl('https://example.com/page');
      expect(pwa).toBeNull();
    });
  });
});
