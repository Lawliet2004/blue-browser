import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import type { ReadingListItem } from '@shared/tab-types';
import { useReadingListStore } from './readingListStore';

describe('Reading List Store', () => {
  const mockItems: ReadingListItem[] = [
    { id: 1, title: 'Google', url: 'https://google.com', favicon: null, createdAt: Date.now(), readStatus: 0 },
    { id: 2, title: 'GitHub', url: 'https://github.com', favicon: null, createdAt: Date.now(), readStatus: 1 },
  ];

  beforeAll(() => {
    (global as any).window = global.window || {};
    (global.window as any).bridge = {
      getReadingList: vi.fn().mockResolvedValue(mockItems),
      addReadingListItem: vi.fn().mockImplementation((item: any) => Promise.resolve({ ...item, id: 999, createdAt: Date.now(), readStatus: 0 })),
      updateReadingListItem: vi.fn().mockResolvedValue(undefined),
      removeReadingListItem: vi.fn().mockResolvedValue(undefined),
    };
  });

  beforeEach(() => {
    useReadingListStore.setState({ items: [] });
    vi.clearAllMocks();
  });

  it('starts empty', () => {
    expect(useReadingListStore.getState().items).toHaveLength(0);
  });

  it('refresh fetches and sets reading items', async () => {
    await useReadingListStore.getState().refresh();
    expect(window.bridge.getReadingList).toHaveBeenCalledTimes(1);
    expect(useReadingListStore.getState().items).toHaveLength(2);
  });

  it('add appends a new item', async () => {
    await useReadingListStore.getState().refresh();
    const newItem = {
      title: 'Antigravity',
      url: 'https://antigravity.ai',
      favicon: null,
    };
    await useReadingListStore.getState().add(newItem);
    expect(window.bridge.addReadingListItem).toHaveBeenCalledWith(newItem);
    
    const items = useReadingListStore.getState().items;
    expect(items.some(b => b.url === 'https://antigravity.ai')).toBe(true);
  });

  it('updateStatus updates the readStatus', async () => {
    await useReadingListStore.getState().refresh();
    await useReadingListStore.getState().updateStatus(1, 1);
    expect(window.bridge.updateReadingListItem).toHaveBeenCalledWith(1, 1);
    
    const items = useReadingListStore.getState().items;
    expect(items.find(x => x.id === 1)?.readStatus).toBe(1);
  });

  it('remove deletes a reading list item by URL', async () => {
    await useReadingListStore.getState().refresh();
    await useReadingListStore.getState().remove('https://google.com');
    expect(window.bridge.removeReadingListItem).toHaveBeenCalledWith('https://google.com');
    
    const items = useReadingListStore.getState().items;
    expect(items.some(x => x.url === 'https://google.com')).toBe(false);
  });
});
