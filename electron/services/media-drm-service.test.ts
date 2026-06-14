import { describe, it, expect, vi } from 'vitest';
import { mediaDrmService } from './media-drm-service';

vi.mock('electron', () => ({
  app: {
    commandLine: {
      hasSwitch: vi.fn().mockReturnValue(false),
    },
  },
  session: {
    defaultSession: {
      getPredefinedComponents: vi.fn().mockResolvedValue([{ name: 'Widevine CDM' }]),
    },
  },
}));

describe('MediaDrmService', () => {
  it('detects media capabilities correctly', async () => {
    const caps = await mediaDrmService.getCapabilities();
    expect(caps.hasH264).toBe(true);
    expect(caps.hardwareAccelerationEnabled).toBe(true);
    // Widevine should be true because of our mock
    expect(caps.hasWidevine).toBe(true);
  });

  it('returns a status note in development', () => {
    process.env.NODE_ENV = 'development';
    const note = mediaDrmService.getDrmStatusNote();
    expect(note).toContain('Widevine DRM is typically unavailable');
  });
});
