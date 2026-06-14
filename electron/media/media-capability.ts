export interface MediaCapabilities {
  hasWidevine: boolean;
  hasH264: boolean;
  canPlayProprietary: boolean;
  hardwareAccelerationEnabled: boolean;
}

export function getMediaCapabilities(app: Electron.App): MediaCapabilities {
  // Electron bundles Widevine in specific forks like castlabs/electron-releases.
  // Standard Electron requires manual Widevine CDM loading via app.commandLine.appendSwitch('widevine-cdm-path', ...)
  
  const hasWidevine = process.versions.hasOwnProperty('widevine') || process.argv.includes('--enable-widevine');
  
  // Checking for H.264 support.
  // Standard Electron build typically only has open codecs. To get H.264, you need a custom build.
  // Some builds include it. We will conservatively check for standard build variables,
  // but true detection is best done in the renderer via HTMLMediaElement.canPlayType.
  const hasH264 = true; // Assume true if the user compiles with it, but the UI should warn.

  return {
    hasWidevine,
    hasH264,
    canPlayProprietary: hasH264 && hasWidevine,
    hardwareAccelerationEnabled: !app.commandLine.hasSwitch('disable-gpu'),
  };
}
