import { autoUpdater } from 'electron-updater';
import { BrowserWindow, ipcMain } from 'electron';
import { IPC, type UpdateStatus, type UpdateStatusEvent } from '../shared/ipc-types';

const activeWindows = new Set<BrowserWindow>();

function sendStatus(win: BrowserWindow, status: UpdateStatus, extra?: Partial<Omit<UpdateStatusEvent, 'status'>>) {
  if (!win.isDestroyed()) {
    win.webContents.send(IPC.UpdateStatusChanged, { status, ...extra } satisfies UpdateStatusEvent);
  }
}

function broadcastStatus(status: UpdateStatus, extra?: Partial<Omit<UpdateStatusEvent, 'status'>>) {
  for (const win of activeWindows) {
    sendStatus(win, status, extra);
  }
}

export function registerUpdater(windows: Map<string, BrowserWindow>) {
  for (const win of windows.values()) {
    activeWindows.add(win);
  }

  autoUpdater.autoDownload = false;

  autoUpdater.on('checking-for-update', () => {
    broadcastStatus('checking');
  });

  autoUpdater.on('update-available', (info) => {
    broadcastStatus('update-available', { version: info.version });
  });

  autoUpdater.on('update-not-available', () => {
    broadcastStatus('update-not-available');
  });

  autoUpdater.on('download-progress', (progress) => {
    broadcastStatus('downloading', { percent: progress.percent });
  });

  autoUpdater.on('update-downloaded', (info) => {
    broadcastStatus('downloaded', { version: info.version });
  });

  autoUpdater.on('error', (err) => {
    broadcastStatus('error', { error: err.message });
  });
}

export function checkForUpdates(win: BrowserWindow) {
  sendStatus(win, 'checking');
  autoUpdater.checkForUpdates().catch((err) => {
    sendStatus(win, 'error', { error: String(err) });
  });
}

export function downloadUpdate(win: BrowserWindow) {
  autoUpdater.downloadUpdate().catch((err) => {
    sendStatus(win, 'error', { error: String(err) });
  });
}

export function installUpdate(_win: BrowserWindow) {
  autoUpdater.quitAndInstall();
}

export function unregisterUpdater() {
  autoUpdater.removeAllListeners();
  activeWindows.clear();
}
