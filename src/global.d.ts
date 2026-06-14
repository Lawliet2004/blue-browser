import type { BrowserBridge } from '@shared/ipc-types';

declare global {
  interface Window {
    bridge: BrowserBridge;
  }
}

export {};
