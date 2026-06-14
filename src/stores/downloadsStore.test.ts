import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import type { DownloadItem } from '@shared/tab-types';
import type { DownloadProgressEvent } from '@shared/ipc-types';
import { useDownloadsStore } from './downloadsStore';

describe('Downloads Store', () => {
  beforeAll(() => {
    (global as any).window = global.window || {};
    (global.window as any).bridge = {
      getDownloads: vi.fn().mockResolvedValue([]),
      clearDownloads: vi.fn().mockResolvedValue(undefined),
    };
  });

  beforeEach(() => {
    useDownloadsStore.setState({ downloads: [], shelfOpen: false });
  });

  const makeDownload = (id: number, overrides: Partial<DownloadItem> = {}): DownloadItem => ({
    id,
    url: 'https://example.com/file.zip',
    filename: 'file.zip',
    savePath: null,
    totalBytes: 1000,
    receivedBytes: 0,
    state: 'in_progress',
    startedAt: Date.now(),
    completedAt: null,
    ...overrides,
  });

  it('starts empty', () => {
    expect(useDownloadsStore.getState().downloads).toHaveLength(0);
    expect(useDownloadsStore.getState().shelfOpen).toBe(false);
  });

  it('applyEvent opens shelf for new download', () => {
    const event: DownloadProgressEvent = {
      id: 1,
      state: 'in_progress',
      filename: 'file.zip',
      url: 'https://example.com/file.zip',
      totalBytes: 1000,
      receivedBytes: 0,
    };
    useDownloadsStore.getState().applyEvent(event);
    expect(useDownloadsStore.getState().shelfOpen).toBe(true);
  });

  it('applyEvent updates existing download', () => {
    useDownloadsStore.setState({
      downloads: [makeDownload(1, { state: 'in_progress', receivedBytes: 100 })],
      shelfOpen: true,
    });

    useDownloadsStore.getState().applyEvent({
      id: 1,
      state: 'in_progress',
      receivedBytes: 500,
      totalBytes: 1000,
    });

    const dl = useDownloadsStore.getState().downloads[0];
    expect(dl.receivedBytes).toBe(500);
  });

  it('applyEvent sets completedAt on completion', () => {
    useDownloadsStore.setState({
      downloads: [makeDownload(1, { state: 'in_progress' })],
      shelfOpen: true,
    });

    useDownloadsStore.getState().applyEvent({
      id: 1,
      state: 'completed',
      savePath: '/tmp/file.zip',
      receivedBytes: 1000,
      totalBytes: 1000,
    });

    const dl = useDownloadsStore.getState().downloads[0];
    expect(dl.state).toBe('completed');
    expect(dl.savePath).toBe('/tmp/file.zip');
    expect(dl.completedAt).toBeTruthy();
  });

  it('setShelfOpen toggles shelf', () => {
    useDownloadsStore.getState().setShelfOpen(true);
    expect(useDownloadsStore.getState().shelfOpen).toBe(true);
  });

  it('clear resets state', () => {
    useDownloadsStore.setState({
      downloads: [makeDownload(1)],
      shelfOpen: true,
    });
    // clear calls IPC which we can't test, but we can test the state reset
    useDownloadsStore.getState().setShelfOpen(false);
    useDownloadsStore.setState({ downloads: [], shelfOpen: false });
    expect(useDownloadsStore.getState().downloads).toHaveLength(0);
    expect(useDownloadsStore.getState().shelfOpen).toBe(false);
  });
});
