import { BrowserWindow, ipcMain, session, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { IPC, type HardwarePromptEvent, type HardwareDevice } from '../../shared/ipc-types';

class HardwareChooserService {
  private pendingRequests = new Map<string, {
    resolve: (deviceId: string | null) => void;
    webContents: WebContents;
    type: 'usb' | 'serial' | 'bluetooth';
  }>();

  public init() {
    // Bluetooth device selection
    (session.defaultSession as any).on('select-bluetooth-device', (event: any, deviceList: any[], callback: (id: string) => void) => {
      event.preventDefault();
      const requestId = randomUUID();
      const devices: HardwareDevice[] = deviceList.map((d: any) => ({
        id: d.deviceId,
        name: d.deviceName
      }));

      this.promptUser(event.sender as WebContents, requestId, 'bluetooth', devices, (id: string | null) => callback(id || ''));
    });

    // USB device selection
    (session.defaultSession as any).on('select-usb-device', (event: any, details: any, callback: (id: string) => void) => {
      event.preventDefault();
      const requestId = randomUUID();
      const devices: HardwareDevice[] = details.deviceList.map((d: any) => ({
        id: d.deviceId,
        name: d.productName || `USB Device (${d.vendorId}:${d.productId})`,
        vendorId: String(d.vendorId),
        productId: String(d.productId)
      }));

      this.promptUser(event.sender as WebContents, requestId, 'usb', devices, (id: string | null) => callback(id || ''));
    });

    // Serial port selection
    (session.defaultSession as any).on('select-serial-port', (event: any, portList: any[], webContents: WebContents, callback: (id: string) => void) => {
      event.preventDefault();
      const requestId = randomUUID();
      const devices: HardwareDevice[] = portList.map((p: any) => ({
        id: p.portId,
        name: p.displayName || `Serial Port (${p.vendorId}:${p.productId})`,
        vendorId: String(p.vendorId),
        productId: String(p.productId)
      }));

      this.promptUser(webContents, requestId, 'serial', devices, (id: string | null) => callback(id || ''));
    });
  }

  public resolveDevice(requestId: string, deviceId: string | null) {
    const request = this.pendingRequests.get(requestId);
    if (request) {
      request.resolve(deviceId);
      this.pendingRequests.delete(requestId);
    }
  }

  public cancelChooser(requestId: string) {
    const request = this.pendingRequests.get(requestId);
    if (request) {
      request.resolve(null);
      this.pendingRequests.delete(requestId);
    }
  }

  private promptUser(
    webContents: WebContents,
    requestId: string,
    type: 'usb' | 'serial' | 'bluetooth',
    devices: HardwareDevice[],
    callback: (id: string | null) => void
  ) {
    const origin = webContents.getURL();
    
    // Find the parent window to send the IPC to
    const win = BrowserWindow.fromWebContents(webContents);
    if (!win) {
      callback(null);
      return;
    }

    this.pendingRequests.set(requestId, {
      resolve: callback,
      webContents,
      type
    });

    win.webContents.send(IPC.HardwarePrompt, {
      requestId,
      type,
      devices,
      origin
    } as HardwarePromptEvent);
  }
}

export const hardwareChooserService = new HardwareChooserService();
