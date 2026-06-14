import { Session, desktopCapturer, ipcMain, BrowserWindow, WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { IPC } from '../../shared/ipc-types';

// Stores pending screen share requests
const pendingRequests = new Map<string, (response: any) => void>();

let handlersRegistered = false;

function registerWebRTCHandlers() {
  if (handlersRegistered) return;
  handlersRegistered = true;

  // 1. Expose getDesktopSources so the UI can list windows/screens
  ipcMain.handle(IPC.GetDesktopSources, async (event, options: { types: ('window' | 'screen')[] }) => {
    const sources = await desktopCapturer.getSources({
      types: options.types,
      thumbnailSize: { width: 400, height: 400 },
    });
    
    return sources.map(source => ({
      id: source.id,
      name: source.name,
      thumbnailData: source.thumbnail.toDataURL(),
      displayId: source.display_id,
    }));
  });

  // 2. Receive the user's choice from the UI
  ipcMain.handle(IPC.ScreenShareReply, (event, requestId: string, sourceId: string | null) => {
    const callback = pendingRequests.get(requestId);
    if (!callback) return;
    
    pendingRequests.delete(requestId);
    
    if (sourceId) {
      callback({ video: { id: sourceId, name: 'ScreenShare' } as any });
    } else {
      // User cancelled or no source selected
      callback({ video: undefined, audio: undefined } as any);
    }
  });
}

export function setupWebRTC(targetSession: Session) {
  // Ensure global handlers are registered
  registerWebRTCHandlers();

  // Intercept getDisplayMedia calls for this specific session
  targetSession.setDisplayMediaRequestHandler((request, callback) => {
    // Find the active window to show the prompt
    // For simplicity, we just use the first focused window or first window
    const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    if (!mainWindow) {
      callback({ video: undefined, audio: undefined } as any);
      return;
    }

    const requestId = randomUUID();
    pendingRequests.set(requestId, callback);

    const url = request.frame?.url || 'Unknown Origin';

    // Tell UI to show the picker
    mainWindow.webContents.send(IPC.ScreenShareRequest, {
      requestId,
      url,
    });
  });
}
