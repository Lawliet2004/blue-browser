import { IPC, type SyncStatusResult, type SyncDevice } from '../../shared/ipc-types';
import { ipcMain } from 'electron';

class SyncWebsocketService {
  private devices: SyncDevice[] = [
    { id: 'current', name: 'This Device (Chrome Clone)', type: 'desktop', lastSeen: Date.now(), isCurrent: true }
  ];

  public init() {
    // Handlers now managed centrally in ipc-handlers.ts
  }

  public getDevices(): SyncDevice[] {
    return this.devices;
  }

  public revokeDevice(deviceId: string): void {
    if (deviceId !== 'current') {
      this.devices = this.devices.filter(d => d.id !== deviceId);
    }
  }

  public getStatus(): SyncStatusResult {
    // Honesty: We don't have a real-time websocket backend in this clone.
    // We report disconnected/unsupported state.
    return {
      lastSyncTime: 0,
      connectionState: 'disconnected',
      pendingOps: 0,
      error: 'Real-time WebSocket sync requires a dedicated backend server. This clone currently uses Google Drive for durability only.'
    };
  }
}

export const syncWebsocketService = new SyncWebsocketService();
