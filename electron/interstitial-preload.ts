import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('interstitial', {
  reload: () => ipcRenderer.send('interstitial:reload'),
  goBack: () => ipcRenderer.send('interstitial:go-back'),
  proceed: (url: string) => ipcRenderer.send('interstitial:proceed', url),
});
