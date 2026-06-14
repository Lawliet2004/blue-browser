import { useBrowserStore } from '@/stores/browserStore';

export function useActiveTab() {
  return useBrowserStore((s) => {
    if (!s.activeTabId) return undefined;
    return s.tabs.find((t) => t.id === s.activeTabId);
  });
}
