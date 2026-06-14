import { app, session } from 'electron';

export interface MediaCapabilities {
  hasWidevine: boolean;
  hasH264: boolean;
  hasHEVC: boolean;
  canPlayProprietary: boolean;
  hardwareAccelerationEnabled: boolean;
}

class MediaDrmService {
  /**
   * Electron's Widevine support depends on:
   * 1. The 'Widevine CDM' component being available/loaded.
   * 2. The app being 'Verified Media Path' (VMP) signed (usually only official builds).
   */
  public async getCapabilities(): Promise<MediaCapabilities> {
    // Basic H.264 is usually available in most Electron builds
    const hasH264 = true;
    
    // HEVC usually requires specialized builds or OS-level support
    const hasHEVC = process.platform === 'win32' || process.platform === 'darwin';

    // Hardware acceleration check
    const hardwareAccelerationEnabled = !app.commandLine.hasSwitch('disable-gpu');

    // Widevine check
    // In many Electron distributions, widevine is not bundled or requires manual provisioning.
    // We check if the CDM is registered in the session.
    let hasWidevine = false;
    try {
      // @ts-ignore - version is available in some electron builds but not all types
      const components = await (session.defaultSession as any).getPredefinedComponents?.() || [];
      hasWidevine = components.some((c: any) => c.name === 'Widevine CDM');
    } catch {
      hasWidevine = false;
    }

    return {
      hasWidevine,
      hasH264,
      hasHEVC,
      canPlayProprietary: hasWidevine && hasH264,
      hardwareAccelerationEnabled,
    };
  }

  public getDrmStatusNote(): string {
    if (process.env.NODE_ENV === 'development') {
      return 'Widevine DRM is typically unavailable in development builds of Electron clones. Production VMP signing is required for most premium streaming services.';
    }
    return '';
  }
}

export const mediaDrmService = new MediaDrmService();
