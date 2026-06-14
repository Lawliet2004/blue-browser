const GOOGLE_AUTH_HOSTS = new Set([
  'accounts.google.com',
  'oauth2.googleapis.com',
  'www.googleapis.com',
  'apis.google.com',
  'ssl.gstatic.com',
  'www.gstatic.com',
]);

const GOOGLE_AUTH_HOST_SUFFIXES = [
  '.googleusercontent.com',
  '.gstatic.com',
];

export function cleanBrowserUserAgent(userAgent: string): string {
  return userAgent
    .replace(/\s?Electron\/[\d.]+/i, '')
    .replace(/\s?ChromeClone\/[\d.]+/i, '')
    .trim();
}

export function isGoogleAuthHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return GOOGLE_AUTH_HOSTS.has(host) || GOOGLE_AUTH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isGoogleAuthUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return isGoogleAuthHost(parsed.hostname);
  } catch {
    return false;
  }
}
