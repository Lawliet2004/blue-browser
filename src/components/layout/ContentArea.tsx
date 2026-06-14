import { lazy, Suspense, useRef, useEffect, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useActiveTab } from '@/hooks/useActiveTab';
import { getInternalRoute, isInternalUrl } from '@/lib/url';
import { SafeBrowsingWarning } from '@/components/newtab/SafeBrowsingWarning';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';

function lazyNamed<T extends Record<string, any>>(loader: () => Promise<T>, name: keyof T) {
  return lazy(() => loader().then((m) => ({ default: m[name] })));
}

const NewTabPage = lazyNamed(() => import('@/components/newtab/NewTabPage'), 'NewTabPage');
const SettingsPage = lazyNamed(() => import('@/components/settings/SettingsPage'), 'SettingsPage');
const HistoryPage = lazyNamed(() => import('@/components/history/HistoryPage'), 'HistoryPage');
const DownloadsPage = lazyNamed(() => import('@/components/downloads/DownloadsPage'), 'DownloadsPage');
const BookmarksPage = lazyNamed(() => import('@/components/bookmarks/BookmarksPage'), 'BookmarksPage');
const TerminalPage = lazyNamed(() => import('@/components/terminal/TerminalPage'), 'TerminalPage');
const PasswordsPage = lazyNamed(() => import('@/components/passwords/PasswordsPage'), 'PasswordsPage');
const PdfViewerPage = lazyNamed(() => import('@/components/pdf/PdfViewerPage'), 'PdfViewerPage');
const ReaderPage = lazyNamed(() => import('@/components/reader/ReaderPage'), 'ReaderPage');
const ExtensionsPage = lazyNamed(() => import('@/components/extensions/ExtensionsPage'), 'ExtensionsPage');
const ViewSourcePage = lazyNamed(() => import('@/components/newtab/ViewSourcePage'), 'ViewSourcePage');
const PrivacyDashboard = lazyNamed(() => import('@/components/privacy/PrivacyDashboard'), 'PrivacyDashboard');
const WebStorePage = lazyNamed(() => import('@/components/webstore/WebStorePage'), 'WebStorePage');
const PasskeysPage = lazyNamed(() => import('@/components/passkeys/PasskeysPage'), 'PasskeysPage');
const DevToolsPage = lazyNamed(() => import('@/components/devtools/DevToolsPage'), 'DevToolsPage');
const FlagsPage = lazyNamed(() => import('@/components/flags/FlagsPage'), 'FlagsPage');
const AutofillPage = lazyNamed(() => import('@/components/autofill/AutofillPage'), 'AutofillPage');
const DiagnosticsPage = lazyNamed(() => import('@/components/shared/DiagnosticsPage'), 'DiagnosticsPage');

interface ContentAreaProps {
  sidebarWidth?: number;
  shellHeight?: number;
}

/**
 * Renders the React-based page when the active tab is on a chrome:// URL.
 * Otherwise yields nothing — the BrowserView occupies the area.
 */
export const ContentArea = memo(function ContentArea({ sidebarWidth = 0, shellHeight = 68 }: ContentAreaProps) {
  const activeTab = useActiveTab();
  const scrollRef = useRef<HTMLDivElement>(null);
  const tabLayout = useSettingsStore((s) => s.settings.tabLayout);
  const isVertical = tabLayout === 'vertical';

  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  });

  if (!activeTab) return null;
  if (!isInternalUrl(activeTab.url)) return null;

  const route = getInternalRoute(activeTab.url);

  return (
    <AnimatePresence mode="wait">
      <motion.div
        ref={scrollRef}
        key={`${activeTab.id}-${route}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        className="absolute inset-0 z-10 overflow-y-auto bg-surface text-text-primary"
      >
        <ErrorBoundary>
        <Suspense fallback={null}>
          {route === 'newtab' && <NewTabPage />}
          {route.startsWith('settings') && <SettingsPage route={route} />}
          {route === 'history' && <HistoryPage />}
          {route === 'downloads' && <DownloadsPage />}
          {route === 'bookmarks' && <BookmarksPage />}
          {route === 'terminal' && <TerminalPage />}
          {route === 'passwords' && <PasswordsPage />}
          {route === 'pdf-viewer' && <PdfViewerPage />}
          {route === 'reader' && <ReaderPage />}
          {route === 'extensions' && <ExtensionsPage />}
          {route === 'webstore' && <WebStorePage />}
          {route.startsWith('devtools') && <DevToolsPage />}
          {route === 'view-source' && <ViewSourcePage />}
          {route === 'privacy' && <PrivacyDashboard />}
          {route.startsWith('flags') && <FlagsPage />}
          {route === 'autofill' && <AutofillPage />}
          {route === 'passkeys' && <PasskeysPage />}
          {route === 'diagnostics' && <DiagnosticsPage />}
        </Suspense>
        </ErrorBoundary>
      </motion.div>
    </AnimatePresence>
  );
});
