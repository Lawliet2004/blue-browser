import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetDb, store } = vi.hoisted(() => {
  const store = new Map<string, { id: number; url: string; title: string; favicon: string | null; created_at: number; read_status: number }>();
  let nextId = 1;
  let nextTimestamp = 1000;

  const db = {
    prepare: (sql: string) => ({
      get: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.includes('insert into reading_list')) {
          const [profileId, url, title, favicon] = args;
          const existing = Array.from(store.values()).find(x => x.url === url);
          if (existing) {
            existing.title = title;
            existing.favicon = favicon || null;
            return existing;
          }
          const id = nextId++;
          const row = {
            id,
            url,
            title,
            favicon: favicon || null,
            created_at: nextTimestamp++,
            read_status: 0
          };

          store.set(url, row);
          return row;
        }
        return null;
      },
      run: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.includes('delete from reading_list')) {
          const [url, profileId] = args;
          store.delete(url);
        } else if (s.includes('update reading_list')) {
          const [status, id, profileId] = args;
          const item = Array.from(store.values()).find(x => x.id === id);
          if (item) {
            item.read_status = status;
          }
        }
      },
      all: (...args: any[]) => {
        return Array.from(store.values()).sort((a, b) => b.created_at - a.created_at);
      }
    })
  };

  return { mockGetDb: vi.fn(() => db), store };
});

vi.mock('./database', () => ({
  getDb: mockGetDb,
  initDatabase: vi.fn(),
  closeDatabase: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { getPath: vi.fn().mockReturnValue('/tmp/test') },
}));

import {
  addReadingItem,
  removeReadingItem,
  updateReadingItemStatus,
  getAllReadingItems,
} from './reading-list';

describe('Reading List Database Operations', () => {
  beforeEach(() => {
    store.clear();
  });

  it('should add a reading item', () => {
    const item = addReadingItem('default', {
      url: 'https://example.com',
      title: 'Example Domain',
      favicon: 'https://example.com/favicon.ico'
    });

    expect(item.id).toBeDefined();
    expect(item.url).toBe('https://example.com');
    expect(item.title).toBe('Example Domain');
    expect(item.favicon).toBe('https://example.com/favicon.ico');
    expect(item.readStatus).toBe(0);
    expect(store.size).toBe(1);
  });

  it('should get all reading items sorted', () => {
    addReadingItem('default', { url: 'https://a.com', title: 'A' });
    addReadingItem('default', { url: 'https://b.com', title: 'B' });

    const all = getAllReadingItems('default');
    expect(all.length).toBe(2);
    expect(all[0].url).toBe('https://b.com'); // sorted by created_at DESC in our mock
  });

  it('should update reading item status', () => {
    const item = addReadingItem('default', { url: 'https://example.com', title: 'Example' });
    expect(item.readStatus).toBe(0);

    updateReadingItemStatus('default', item.id!, 1);
    const all = getAllReadingItems('default');
    expect(all[0].readStatus).toBe(1);
  });

  it('should remove a reading item', () => {
    addReadingItem('default', { url: 'https://example.com', title: 'Example' });
    expect(store.size).toBe(1);

    removeReadingItem('default', 'https://example.com');
    expect(store.size).toBe(0);
  });
});
