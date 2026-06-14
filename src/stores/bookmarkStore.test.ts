import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import type { Bookmark } from '@shared/tab-types';
import { useBookmarkStore } from './bookmarkStore';

describe('Bookmark Store', () => {
  const mockBookmarks: Bookmark[] = [
    { id: 1, title: 'Google', url: 'https://google.com', favicon: null, folder: 'Bookmarks bar', position: 1, createdAt: Date.now() },
    { id: 2, title: 'GitHub', url: 'https://github.com', favicon: null, folder: 'Other bookmarks', position: 0, createdAt: Date.now() },
    { id: 3, title: 'Vite', url: 'https://vitejs.dev', favicon: null, folder: 'Bookmarks bar', position: 0, createdAt: Date.now() },
  ];

  beforeAll(() => {
    (global as any).window = global.window || {};
    (global.window as any).bridge = {
      getBookmarks: vi.fn().mockResolvedValue(mockBookmarks),
      getBookmarkFolders: vi.fn().mockResolvedValue(['Bookmarks bar', 'Other bookmarks']),
      addBookmark: vi.fn().mockImplementation((b: Bookmark) => Promise.resolve({ ...b, id: 999, createdAt: Date.now() })),
      removeBookmark: vi.fn().mockResolvedValue(undefined),
      updateBookmark: vi.fn().mockResolvedValue(undefined),
    };
  });

  beforeEach(() => {
    useBookmarkStore.setState({ bookmarks: [], folders: ['Bookmarks bar', 'Other bookmarks'] });
    vi.clearAllMocks();
  });

  it('starts empty', () => {
    expect(useBookmarkStore.getState().bookmarks).toHaveLength(0);
  });

  it('refresh fetches and sets bookmarks', async () => {
    await useBookmarkStore.getState().refresh();
    expect(window.bridge.getBookmarks).toHaveBeenCalledTimes(1);
    expect(useBookmarkStore.getState().bookmarks).toHaveLength(3);
  });

  it('add appends a new bookmark', async () => {
    await useBookmarkStore.getState().refresh();
    const newBookmark: Bookmark = {
      id: undefined,
      title: 'Antigravity',
      url: 'https://antigravity.ai',
      favicon: null,
      folder: 'Bookmarks bar',
      position: 2,
      createdAt: 0,
    };
    const saved = await useBookmarkStore.getState().add(newBookmark);
    expect(saved.id).toBe(999);
    expect(window.bridge.addBookmark).toHaveBeenCalledWith(newBookmark);
    
    const bookmarks = useBookmarkStore.getState().bookmarks;
    expect(bookmarks.some(b => b.url === 'https://antigravity.ai')).toBe(true);
  });

  it('remove deletes a bookmark by URL', async () => {
    await useBookmarkStore.getState().refresh();
    await useBookmarkStore.getState().remove('https://google.com');
    expect(window.bridge.removeBookmark).toHaveBeenCalledWith('https://google.com');
    
    const bookmarks = useBookmarkStore.getState().bookmarks;
    expect(bookmarks).toHaveLength(2);
    expect(bookmarks.some(b => b.url === 'https://google.com')).toBe(false);
  });

  it('update modifies an existing bookmark', async () => {
    await useBookmarkStore.getState().refresh();
    const updatedBookmark: Bookmark = {
      ...mockBookmarks[0],
      title: 'Google Search',
    };
    await useBookmarkStore.getState().update(updatedBookmark);
    expect(window.bridge.updateBookmark).toHaveBeenCalledWith(updatedBookmark);
    
    const bookmarks = useBookmarkStore.getState().bookmarks;
    const modified = bookmarks.find(b => b.id === 1)!;
    expect(modified.title).toBe('Google Search');
  });

  it('isBookmarked correctly matches URL', async () => {
    await useBookmarkStore.getState().refresh();
    expect(useBookmarkStore.getState().isBookmarked('https://google.com')).toBe(true);
    expect(useBookmarkStore.getState().isBookmarked('https://nonexistent.com')).toBe(false);
  });

  it('bar returns sorted Bookmarks bar items', async () => {
    await useBookmarkStore.getState().refresh();
    const barItems = useBookmarkStore.getState().bar();
    expect(barItems).toHaveLength(2);
    // Vite has position 0, Google has position 1. So Vite should come first.
    expect(barItems[0].id).toBe(3);
    expect(barItems[1].id).toBe(1);
  });
});
