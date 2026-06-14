import { memo, useState, useEffect, useRef } from 'react';
import { Globe, Terminal, Settings, History, Download, BookOpen, Home, Puzzle, ShoppingCart, Code, CreditCard, Fingerprint } from 'lucide-react';
import { cn } from '@/lib/cn';
import { colorForDomain, firstLetter, hashStringToHue, resolveFavicon, getCachedFavicon, markFaviconFailed } from '@/lib/favicon';
import { getDomain, isInternalUrl, getInternalRoute, getInternalParams } from '@/lib/url';
import type { ReactNode } from 'react';

interface FaviconProps {
  url: string;
  src?: string | null;
  size?: number;
  className?: string;
  rounded?: boolean;
}

/**
 * Render an icon for a chrome:// URL.
 * Returns null if the URL is not a recognized internal page.
 */
function internalIcon(url: string, size: number): { icon: ReactNode; tint: string } | null {
  if (!isInternalUrl(url)) return null;
  const route = getInternalRoute(url);
  const iconSize = Math.round(size * 0.85);

  if (route === 'terminal') {
    const shell = getInternalParams(url).get('shell');
    const tint =
      shell === 'powershell'
        ? 'text-[#3b82f6]'
        : shell === 'bash'
        ? 'text-[#10b981]'
        : shell === 'cmd'
        ? 'text-[#f59e0b]'
        : 'text-text-secondary';
    return { icon: <Terminal size={iconSize} strokeWidth={2} />, tint };
  }
  if (route.startsWith('settings')) {
    return { icon: <Settings size={iconSize} strokeWidth={1.75} />, tint: 'text-text-secondary' };
  }
  if (route === 'history') {
    return { icon: <History size={iconSize} strokeWidth={1.75} />, tint: 'text-text-secondary' };
  }
  if (route === 'downloads') {
    return { icon: <Download size={iconSize} strokeWidth={1.75} />, tint: 'text-text-secondary' };
  }
  if (route === 'bookmarks') {
    return { icon: <BookOpen size={iconSize} strokeWidth={1.75} />, tint: 'text-text-secondary' };
  }
  if (route === 'newtab') {
    return { icon: <Home size={iconSize} strokeWidth={1.75} />, tint: 'text-text-muted' };
  }
  if (route === 'extensions') {
    return { icon: <Puzzle size={iconSize} strokeWidth={1.75} />, tint: 'text-accent-500' };
  }
  if (route === 'webstore') {
    return { icon: <ShoppingCart size={iconSize} strokeWidth={1.75} />, tint: 'text-accent-500' };
  }
  if (route.startsWith('devtools')) {
    return { icon: <Code size={iconSize} strokeWidth={1.75} />, tint: 'text-accent-500' };
  }
  if (route === 'passwords') {
    return { icon: <Puzzle size={iconSize} strokeWidth={1.75} />, tint: 'text-text-secondary' };
  }
  if (route === 'autofill') {
    return { icon: <CreditCard size={iconSize} strokeWidth={1.75} />, tint: 'text-text-secondary' };
  }
  if (route === 'passkeys') {
    return { icon: <Fingerprint size={iconSize} strokeWidth={1.75} />, tint: 'text-text-secondary' };
  }
  return null;
}

/**
 * Check if a URL should use the image-based favicon pipeline
 * (as opposed to an internal icon or globe fallback).
 */
function isExternalUrl(url: string): boolean {
  return !!url && url !== 'about:blank' && !isInternalUrl(url) && !/^chrome:\/\//i.test(url);
}

/**
 * Render the letter-circle fallback for a domain.
 * This is the deterministic colored circle with the first letter.
 */
function LetterFallback({ domain, size, rounded, className }: { domain: string; size: number; rounded: boolean; className?: string }) {
  const hue = hashStringToHue(domain);
  return (
    <span
      className={cn(
        'flex-none flex items-center justify-center text-white font-semibold',
        'select-none',
        rounded ? 'rounded-full' : 'rounded-md',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.55),
        background: colorForDomain(domain, 65, 50),
        boxShadow: `0 1px 2px hsl(${hue}, 65%, 30%, 0.3)`,
      }}
    >
      {firstLetter(domain)}
    </span>
  );
}

function FaviconBase({ url, src, size = 16, className, rounded = false }: FaviconProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const domain = getDomain(url) || url;
  const mountedRef = useRef(true);
  const external = isExternalUrl(url);

  // Hooks must be called unconditionally (before any early returns)
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  // Resolve favicon URL for external URLs — sync cache check + async pipeline
  useEffect(() => {
    if (!external) return;

    // Reset state on url/src change
    setLoaded(false);
    setShowFallback(false);
    setResolvedSrc(null);

    // If explicit src provided (e.g. from page-favicon-updated), use it directly
    if (src) {
      setResolvedSrc(src);
      return;
    }

    // Check in-memory cache for instant display
    const cached = getCachedFavicon(domain);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }

    // No cache hit — show fallback immediately, resolve in background
    setShowFallback(true);

    let cancelled = false;
    resolveFavicon(domain).then((result) => {
      if (cancelled || !mountedRef.current) return;
      if (result) {
        setResolvedSrc(result.url);
        setShowFallback(false);
      }
      // If result is null, keep showing fallback (already visible)
    });

    return () => { cancelled = true; };
  }, [domain, src, external]);

  // --- Render (early returns for internal pages, AFTER hooks) ---

  // Internal pages — render a Lucide icon styled per route
  const internal = internalIcon(url, size);
  if (internal) {
    return (
      <span
        className={cn('flex-none flex items-center justify-center', internal.tint, className)}
        style={{ width: size, height: size }}
      >
        {internal.icon}
      </span>
    );
  }

  // Unknown chrome:// URLs (or about:blank) — generic globe
  if (!external) {
    return (
      <span
        className={cn('flex-none flex items-center justify-center text-text-muted', className)}
        style={{ width: size, height: size }}
      >
        <Globe size={Math.round(size * 0.85)} strokeWidth={1.75} />
      </span>
    );
  }

  // External URL — show image with fallback behind it
  if (resolvedSrc && !showFallback) {
    return (
      <span
        className={cn('relative flex-none inline-flex', className)}
        style={{ width: size, height: size }}
      >
        {/* Letter fallback behind image while loading — prevents blank flash */}
        <LetterFallback domain={domain} size={size} rounded={!!rounded} />
        <img
          src={resolvedSrc}
          alt=""
          onLoad={() => { if (mountedRef.current) setLoaded(true); }}
          onError={() => {
            if (mountedRef.current) {
              markFaviconFailed(domain, resolvedSrc);
              setShowFallback(true);
            }
          }}
          className={cn(
            'absolute inset-0 object-contain transition-opacity duration-200',
            rounded ? 'rounded-full' : 'rounded-sm',
            loaded ? 'opacity-100' : 'opacity-0',
          )}
          style={{ width: size, height: size }}
          draggable={false}
        />
      </span>
    );
  }

  // Letter-circle fallback (deterministic by domain)
  return <LetterFallback domain={domain} size={size} rounded={!!rounded} className={className} />;
}

function sameFaviconProps(prev: FaviconProps, next: FaviconProps): boolean {
  return (
    prev.url === next.url &&
    prev.src === next.src &&
    prev.size === next.size &&
    prev.className === next.className &&
    prev.rounded === next.rounded
  );
}

export const Favicon = memo(FaviconBase, sameFaviconProps);
Favicon.displayName = 'Favicon';
