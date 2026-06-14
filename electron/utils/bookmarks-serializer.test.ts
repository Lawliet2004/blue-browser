import { describe, it, expect } from 'vitest';
import { exportBookmarksToHtml, importBookmarksFromHtml } from './bookmarks-serializer';
import type { Bookmark } from '../../shared/tab-types';

describe('bookmarks-serializer', () => {
  it('performs round-trip HTML export and import preserving hierarchy', () => {
    const inputBookmarks: Bookmark[] = [
      {
        url: 'https://google.com/',
        title: 'Google',
        favicon: 'data:image/png;base64,abc',
        folder: 'Bookmarks bar',
        createdAt: 1716500000000,
      },
      {
        url: 'https://github.com/',
        title: 'GitHub',
        favicon: null,
        folder: 'Bookmarks bar/Development',
        createdAt: 1716510000000,
      },
      {
        url: 'https://news.ycombinator.com/',
        title: 'Hacker News',
        favicon: 'data:image/x-icon;base64,xyz',
        folder: 'Other bookmarks/News',
        createdAt: 1716520000000,
      },
    ];

    // Export to HTML
    const html = exportBookmarksToHtml(inputBookmarks);
    
    expect(html).toContain('<!DOCTYPE NETSCAPE-Bookmark-file-1>');
    expect(html).toContain('<H3 ADD_DATE="');
    expect(html).toContain('Bookmarks bar');
    expect(html).toContain('Development');
    expect(html).toContain('Other bookmarks');
    expect(html).toContain('News');

    // Import back from HTML
    const imported = importBookmarksFromHtml(html);
    
    expect(imported).toHaveLength(3);
    
    // Sort to compare easily
    const sortedInput = [...inputBookmarks].sort((a, b) => a.url.localeCompare(b.url));
    const sortedImported = [...imported].sort((a, b) => a.url.localeCompare(b.url));

    for (let i = 0; i < sortedInput.length; i++) {
      expect(sortedImported[i].url).toBe(sortedInput[i].url);
      expect(sortedImported[i].title).toBe(sortedInput[i].title);
      expect(sortedImported[i].folder).toBe(sortedInput[i].folder);
      if (sortedInput[i].favicon) {
        expect(sortedImported[i].favicon).toBe(sortedInput[i].favicon);
      }
    }
  });
});
