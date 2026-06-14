export type RiskLevel = 'high' | 'medium' | 'low';

export interface PermissionInfo {
  description: string;
  risk: RiskLevel;
  category: 'privacy' | 'system' | 'network' | 'storage' | 'identity' | 'other';
}

export const PERMISSION_CATALOG: Record<string, PermissionInfo> = {
  'tabs': { description: 'Read your browsing history and see all open tabs', risk: 'high', category: 'privacy' },
  'activeTab': { description: 'Access the current tab when you interact with the extension', risk: 'medium', category: 'privacy' },
  'storage': { description: 'Store and retrieve data locally on your device', risk: 'low', category: 'storage' },
  'unlimitedStorage': { description: 'Store unlimited data on your device', risk: 'low', category: 'storage' },
  'cookies': { description: 'Read and modify cookies for any website', risk: 'high', category: 'privacy' },
  'bookmarks': { description: 'Read and modify your bookmarks', risk: 'medium', category: 'privacy' },
  'history': { description: 'Read and modify your browsing history', risk: 'high', category: 'privacy' },
  'downloads': { description: 'Download files and read your download history', risk: 'medium', category: 'system' },
  'downloads.open': { description: 'Open downloaded files on your computer', risk: 'medium', category: 'system' },
  'notifications': { description: 'Show desktop notifications', risk: 'low', category: 'system' },
  'contextMenus': { description: 'Add items to the right-click context menu', risk: 'low', category: 'system' },
  'management': { description: 'Manage other extensions and themes', risk: 'high', category: 'system' },
  'privacy': { description: 'Modify privacy-related browser settings', risk: 'high', category: 'privacy' },
  'proxy': { description: 'Control browser proxy settings', risk: 'high', category: 'network' },
  'webRequest': { description: 'Observe and modify network requests to any website', risk: 'high', category: 'network' },
  'webRequestBlocking': { description: 'Block or redirect network requests', risk: 'high', category: 'network' },
  'debugger': { description: 'Attach to any tab\'s debugger — grants full control over pages', risk: 'high', category: 'system' },
  'clipboardRead': { description: 'Read data from your clipboard', risk: 'high', category: 'privacy' },
  'clipboardWrite': { description: 'Write data to your clipboard', risk: 'medium', category: 'privacy' },
  'identity': { description: 'Access your browser identity and login sessions', risk: 'high', category: 'identity' },
  'identity.email': { description: 'Access your email address', risk: 'medium', category: 'identity' },
  'alarms': { description: 'Schedule code to run at specific times', risk: 'low', category: 'system' },
  'topSites': { description: 'Access your most visited websites', risk: 'medium', category: 'privacy' },
  'sessions': { description: 'Access recently closed tabs and windows', risk: 'medium', category: 'privacy' },
  'geolocation': { description: 'Access your physical location', risk: 'high', category: 'privacy' },
  'nativeMessaging': { description: 'Communicate with native applications on your computer', risk: 'high', category: 'system' },
  'declarativeNetRequest': { description: 'Modify or block network requests using rule sets', risk: 'high', category: 'network' },
  'declarativeNetRequestFeedback': { description: 'See your browsing data while modifying requests', risk: 'high', category: 'network' },
  'scripting': { description: 'Inject JavaScript and CSS into any web page', risk: 'high', category: 'privacy' },
  'userScripts': { description: 'Run custom user scripts on web pages', risk: 'high', category: 'privacy' },
  'webNavigation': { description: 'Monitor your browsing activity across tabs', risk: 'medium', category: 'privacy' },
  'browsingData': { description: 'Clear your browsing data (history, cookies, cache)', risk: 'high', category: 'privacy' },
  'sidePanel': { description: 'Show content in the browser side panel', risk: 'low', category: 'system' },
  'offscreen': { description: 'Run code in a hidden background context', risk: 'medium', category: 'system' },
  'fontSettings': { description: 'Manage font settings for the browser', risk: 'medium', category: 'system' },
  'idle': { description: 'Detect when your computer is idle', risk: 'low', category: 'system' },
  'power': { description: 'Override system power management (prevent sleep)', risk: 'low', category: 'system' },
  'enterprise.deviceAttributes': { description: 'Read device identification information', risk: 'high', category: 'system' },
  'contentSettings': { description: 'Change content settings for any website', risk: 'high', category: 'privacy' },
};

export function getPermissionInfo(permission: string): PermissionInfo {
  return PERMISSION_CATALOG[permission] ?? {
    description: `Requests the "${permission}" permission`,
    risk: 'medium',
    category: 'other',
  };
}

export function getHostPermissionSummary(hosts: string[]): string {
  if (hosts.length === 0) return 'No sites';
  if (hosts.some(h => h === '<all_urls>' || h === '*://*/*' || h === 'http://*/*' || h === 'https://*/*')) {
    return 'All websites';
  }
  if (hosts.length === 1) return '1 site';
  return `${hosts.length} sites`;
}

export function getHighestRisk(permissions: string[]): RiskLevel {
  const risks = permissions.map(p => getPermissionInfo(p).risk);
  if (risks.includes('high')) return 'high';
  if (risks.includes('medium')) return 'medium';
  return 'low';
}

export function riskLabel(risk: RiskLevel): string {
  switch (risk) {
    case 'high': return 'High';
    case 'medium': return 'Medium';
    case 'low': return 'Low';
  }
}

export function riskColor(risk: RiskLevel): string {
  switch (risk) {
    case 'high': return 'text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/20';
    case 'medium': return 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20';
    case 'low': return 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
  }
}
