import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { installGlobalErrorHandlers } from './globalErrors';

describe('installGlobalErrorHandlers', () => {
  beforeEach(() => {
    (window as any).bridge.logRendererError = vi.fn();
  });
  afterEach(() => {
    delete (window as any).bridge.logRendererError;
  });

  it('captures window error events and forwards them to the bridge sink', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    installGlobalErrorHandlers(); // idempotent — safe to call repeatedly
    window.dispatchEvent(new ErrorEvent('error', { message: 'boom', error: new Error('boom') }));
    expect((window as any).bridge.logRendererError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', message: 'boom' }),
    );
    spy.mockRestore();
  });
});
