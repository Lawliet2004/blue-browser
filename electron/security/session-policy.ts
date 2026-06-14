/**
 * Session-level security policies applied once at app boot.
 *
 * Covers:
 *   - Permission request handler — deny dangerous capabilities by default
 *   - Permission check handler — block synchronous permission grants
 *   - User-agent lockdown — set a stable UA, drop any legacy strings
 *   - HTTP header policies — strip cookies on cross-origin? (we don't, but
 *     we DO refuse to attach Authorization automatically)
 *   - Disable navigator.webdriver detection by web pages? (we leave default)
 */
import { app, session, type Session } from 'electron';
import { getAllSettings } from '../db/settings';
import { getSitePermission } from '../db/permissions';
import { isMaliciousUrl, isBypassed } from './safe-browsing';
import { cleanBrowserUserAgent, isGoogleAuthUrl } from './google-auth';
import { setupWebRTC } from './webrtc-handler';
import { getAdblockEngine, type RequestContext } from '../adblock';
import type { ResourceType } from '../adblock';

/**
 * Permissions that may surveil or fingerprint the user.
 * We deny these by default. The user can still enable per-site via a future
 * settings UI; for now, a hard deny is the safe baseline.
 *
 * Notably *allowed*: 'fullscreen' and 'pointerLock'. Both are essential for
 * normal video playback (YouTube, Netflix, Twitch) and for in-browser games.
 * Denying fullscreen specifically breaks the F-key in every video player; the
 * cost is much higher than the privacy upside, since any site can already
 * temporarily take over the viewport with CSS.
 */
const DANGEROUS_PERMISSIONS = new Set([
  'media', // camera/mic combined
  'geolocation',
  'notifications',
  'midi',
  'midiSysex',
  'openExternal', // would launch native handlers
  'serial',
  'usb',
  'hid',
  'bluetooth',
  'storage-access',
  'top-level-storage-access',
  'idle-detection',
  'window-management',
  'window-placement',
  'screen-wake-lock',
  'system-wake-lock',
  'persistent-storage',
  'background-sync',
  'background-fetch',
  'periodic-background-sync',
  'speaker-selection',
  'display-capture',
]);

// Ad-blocking is now handled by the AdblockEngine (electron/adblock/)
// The old hardcoded domain Set has been replaced with a full rule-driven pipeline.

const httpsBypassHosts = new Set<string>();
const upgradedUrls = new Map<number, string>();

export function addHttpsBypass(host: string): void {
  httpsBypassHosts.add(host.toLowerCase());
}

export function isHttpsBypassed(host: string): boolean {
  return httpsBypassHosts.has(host.toLowerCase());
}

export function trackUpgradedUrl(webContentsId: number, originalUrl: string): void {
  upgradedUrls.set(webContentsId, originalUrl);
}

export function getOriginalUpgradedUrl(webContentsId: number): string | undefined {
  return upgradedUrls.get(webContentsId);
}

export function clearUpgradedUrl(webContentsId: number): void {
  upgradedUrls.delete(webContentsId);
}

export function clearAllHttpsBypasses(): void {
  httpsBypassHosts.clear();
}

let onBlockedRequestCallback: ((webContentsId: number, domain: string) => void) | null = null;
let getOriginForWebContents: ((webContentsId: number) => string) | null = null;

function shouldPreserveCookiesForRequest(details: Electron.OnBeforeSendHeadersListenerDetails): boolean {
  return details.resourceType === 'mainFrame' || isGoogleAuthUrl(details.url);
}

/**
 * Check if two hostnames share the same registrable domain (eTLD+1).
 * For example, "sub.example.com" and "example.com" share "example.com".
 * "example.com" and "other.com" do not share a registrable domain.
 */
function isSameRegistrableDomain(a: string, b: string): boolean {
  if (a === b) return true;
  // Extract eTLD+1 (simplified: take last two parts of the hostname)
  const getRegistrableDomain = (hostname: string): string => {
    const parts = hostname.split('.');
    if (parts.length <= 2) return hostname;
    // Handle common multi-part TLDs
    const multiPartTlds = ['co.uk', 'com.au', 'co.jp', 'com.br', 'co.in', 'org.uk', 'net.au'];
    const lastTwo = parts.slice(-2).join('.');
    if (multiPartTlds.includes(lastTwo)) {
      return parts.slice(-3).join('.');
    }
    return lastTwo;
  };
  return getRegistrableDomain(a) === getRegistrableDomain(b);
}

export function setOnBlockedRequestCallback(cb: (webContentsId: number, domain: string) => void) {
  onBlockedRequestCallback = cb;
}

export function setGetOriginForWebContents(cb: (webContentsId: number) => string) {
  getOriginForWebContents = cb;
}

export function isAdblockingEnabledForWebContents(profileId: string, webContentsId: number): boolean {
  const settings = getAllSettings(profileId);
  if (!getOriginForWebContents) return settings.adBlockingEnabled;
  const initiatorOrigin = getOriginForWebContents(webContentsId);
  if (!initiatorOrigin) return settings.adBlockingEnabled;
  const siteAdblockPermission = getSitePermission(profileId, initiatorOrigin, 'adblock');
  if (siteAdblockPermission === 'allow') return true;
  if (siteAdblockPermission === 'block') return false;
  return settings.adBlockingEnabled;
}

/**
 * Apply per-session security policies. Call once during app boot.
 */
export function applySessionSecurity(profileId: string, targetSession: Session = session.defaultSession): void {
  // Initialize WebRTC Screen Share interceptor
  setupWebRTC(targetSession);

  // 1. Permission request handler (async, when site asks)
  targetSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents ? webContents.getURL() : '';
    const isShell = url.startsWith('http://localhost:5173') || url.startsWith('file://') || url.startsWith('chrome://');
    
    if (isShell) {
      callback(true);
      return;
    }

    if (permission === 'mediaKeySystem') {
      const settings = getAllSettings(profileId);
      callback(settings.drmEnabled);
      return;
    }

    try {
      const origin = new URL(url).hostname;
      const setting = getSitePermission(profileId, origin, permission);
      if (setting === 'allow') {
        callback(true);
        return;
      } else if (setting === 'block') {
        callback(false);
        return;
      }
    } catch { /* ignore */ }

    if (DANGEROUS_PERMISSIONS.has(permission)) {
      callback(false);
      return;
    }
    // Allow benign ones (clipboard-read may be needed by some sites)
    callback(true);
  });

  // 2. Permission check handler (sync, called by Chromium for some APIs)
  targetSession.setPermissionCheckHandler((webContents, permission) => {
    const url = webContents ? webContents.getURL() : '';
    const isShell = url.startsWith('http://localhost:5173') || url.startsWith('file://') || url.startsWith('chrome://');
    
    if (isShell) {
      return true;
    }

    if (permission === 'mediaKeySystem') {
      const settings = getAllSettings(profileId);
      return settings.drmEnabled;
    }

    try {
      const origin = new URL(url).hostname;
      const setting = getSitePermission(profileId, origin, permission);
      if (setting === 'allow') return true;
      if (setting === 'block') return false;
    } catch { /* ignore */ }

    if (DANGEROUS_PERMISSIONS.has(permission)) return false;
    return true;
  });

  // 3. Device permission handler — deny WebUSB/WebHID/WebSerial/WebBluetooth picks
  targetSession.setDevicePermissionHandler(() => false);

  // 4. Stable user agent — strip Electron + our app name to reduce fingerprint
  //    surface and avoid sites breaking on "Electron/X.Y.Z" UA detection.
  const cleanedUa = cleanBrowserUserAgent(targetSession.getUserAgent());
  targetSession.setUserAgent(cleanedUa);
  app.userAgentFallback = cleanedUa;

  // 4b. Identity Service — apply identity profile (UA + Client Hints)
  let identityService: any = null;
  try {
    const { getIdentityService } = require('./identity-service');
    identityService = getIdentityService(profileId);
    const identityProfile = identityService.getProfile();
    if (identityProfile.userAgent) {
      targetSession.setUserAgent(identityProfile.userAgent);
      app.userAgentFallback = identityProfile.userAgent;
    }
  } catch { /* identity-service module not available (e.g., in tests) */ }

  // 5. Privacy: Do Not Track & Cookie Policy & Ad-blocking & Identity
  targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const settings = getAllSettings(profileId);
    const requestHeaders = { ...details.requestHeaders };

    // Do Not Track
    if (settings.doNotTrack) {
      requestHeaders['DNT'] = '1';
    }

    // Cookie Policy Engine (replaces brittle header-stripping)
    if (settings.blockThirdPartyCookies && !shouldPreserveCookiesForRequest(details)) {
      try {
        const parsed = new URL(details.url);
        const hostname = parsed.hostname.toLowerCase();
        const referrer = details.referrer;
        let topLevelHostname = '';
        let isCrossSite = false;
        let isSameSite = false;

        if (referrer) {
          try {
            const referrerUrl = new URL(referrer);
            topLevelHostname = referrerUrl.hostname.toLowerCase();
            isCrossSite = hostname !== topLevelHostname;
            // Same-site: same registrable domain (eTLD+1)
            isSameSite = isSameRegistrableDomain(hostname, topLevelHostname);
          } catch { /* invalid referrer */ }
        }

        try {
          const { getCookiePolicyEngine } = require('./cookie-policy');
          const cookiePolicy = getCookiePolicyEngine(profileId);
          const decision = cookiePolicy.evaluate({
            url: details.url,
            hostname,
            topLevelHostname,
            referer: referrer || null,
            isMainFrame: details.resourceType === 'mainFrame',
            resourceType: details.resourceType || 'other',
            isCrossSite,
            isSameSite,
            frameOrigin: referrer || null,
          });

          if (!decision.allow) {
            delete requestHeaders['Cookie'];
            delete requestHeaders['cookie'];
          }
        } catch { /* cookie-policy module not available */ }
      } catch { /* invalid URL — skip */ }
    }

    // Identity Service — apply Client Hints headers
    if (identityService) {
      try {
        const hostname = (() => { try { return new URL(details.url).hostname; } catch { return ''; } })();
        if (hostname) {
          const headers = identityService.applyToHeaders(requestHeaders, hostname);
          Object.assign(requestHeaders, headers);
        }
      } catch { /* ignore */ }
    }

    callback({ requestHeaders });
  });

  targetSession.webRequest.onBeforeRequest(async (details, callback) => {
    // Always allow Google auth URLs (non-blockable)
    if (isGoogleAuthUrl(details.url)) {
      return callback({ cancel: false });
    }

    const settings = getAllSettings(profileId);
    
    // HTTPS-Only Mode upgrade
    if (settings.httpsOnlyMode && details.resourceType === 'mainFrame' && details.url.startsWith('http://')) {
      try {
        const urlObj = new URL(details.url);
        const host = urlObj.hostname.toLowerCase();
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local');
        
        if (!isLocal && !isHttpsBypassed(host)) {
          const upgradedUrl = details.url.replace(/^http:\/\//i, 'https://');
          trackUpgradedUrl(details.webContentsId ?? 0, details.url);
          return callback({ redirectURL: upgradedUrl });
        }
      } catch (err) {
        console.error('[HTTPS-Only] Failed to parse URL for upgrade:', err);
      }
    }
    
    // Safe Browsing block & redirect
    if (settings.safeBrowsing !== 'off') {
      const malicious = await isMaliciousUrl(profileId, details.url);
      if (malicious && !isBypassed(details.url)) {
        if (details.resourceType === 'mainFrame') {
          const warningUrl = `chrome://safe-browsing-warning?url=${encodeURIComponent(details.url)}`;
          return callback({ redirectURL: warningUrl });
        } else {
          return callback({ cancel: true });
        }
      }
    }
    
    // Ad-blocking via rule engine
    let isAdblockingEnabledForSite = details.webContentsId
      ? isAdblockingEnabledForWebContents(profileId, details.webContentsId)
      : getAllSettings(profileId).adBlockingEnabled;

    if (isAdblockingEnabledForSite) {
      try {
        const url = new URL(details.url);
        const host = url.hostname.toLowerCase();
        const documentHost = getOriginForWebContents ? getOriginForWebContents(details.webContentsId ?? 0) : '';
        const isThirdParty = documentHost ? !host.endsWith(documentHost) && !documentHost.endsWith(host) : false;

        const context: RequestContext = {
          url: details.url,
          hostname: host,
          documentHostname: documentHost,
          resourceType: (details.resourceType || 'other') as ResourceType,
          isThirdParty,
        };

        const result = getAdblockEngine().evaluate(profileId, context);

        if (result.blocked) {
          if (onBlockedRequestCallback && details.webContentsId) {
            onBlockedRequestCallback(details.webContentsId, host);
            getAdblockEngine().incrementTabBlockCount(details.webContentsId);
          }
          return callback({ cancel: true });
        }
      } catch {
        // invalid URL
      }
    }

    callback({ cancel: false });
  });

  targetSession.webRequest.onHeadersReceived((details, callback) => {
    if (details.resourceType === 'mainFrame' || details.resourceType === 'subFrame') {
      const contentType = details.responseHeaders?.['content-type'] || details.responseHeaders?.['Content-Type'];
      const isPdf = contentType && contentType[0].toLowerCase().includes('application/pdf');
      
      if (isPdf && !details.url.startsWith('chrome://pdf')) {
        // Redirect to internal PDF viewer
        return callback({
          cancel: false,
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Disposition': ['inline'], // try to force inline
          },
        });
      }
    }
    callback({ cancel: false });
  });
}
