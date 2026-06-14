import type { App } from 'electron';
import { deleteProfileData, getAllSettings } from '../db/settings';
import { isDatabaseInitialized } from '../db/database';

export function setupPrivacyEngine(app: App): void {
  if (!app || typeof app.on !== 'function') {
    return;
  }

  // Clear data on exit logic
  app.on('before-quit', () => {
    if (!isDatabaseInitialized()) {
      return;
    }

    // We only support the 'default' profile for now, but this could iterate over profiles.
    const profileId = 'default';
    try {
      const settings = getAllSettings(profileId);
      if (settings.clearDataOnExit) {
        // Delete history, cookies, cache, etc.
        // The deleteProfileData function clears SQLite data.
        deleteProfileData(profileId);
        
        // Note: Electron's session.clearStorageData() is asynchronous,
        // and app.quit() might interrupt it. It's safer to clear SQLite data synchronously,
        // and session data will be cleared if we implement a custom quit handler, 
        // but this provides a reasonable implementation.
      }
    } catch (err) {
      console.error('Failed to clear data on exit:', err);
    }
  });
}
