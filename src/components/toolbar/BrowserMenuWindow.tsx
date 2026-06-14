import { useEffect, useState } from 'react';
import {
  Code,
  CreditCard,
  Download,
  Eye,
  Fingerprint,
  HelpCircle,
  History,
  Key,
  Plus,
  Printer,
  Settings,
  Terminal,
  X,
  Monitor,
  Puzzle,
  ShoppingCart,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export function BrowserMenuWindow() {
  const [activeTabId] = useState(() => new URLSearchParams(window.location.search).get('activeTabId') || '');
  const [activeTabUrl] = useState(() => new URLSearchParams(window.location.search).get('activeTabUrl') || '');
  const [activeTabIsInternal] = useState(() => new URLSearchParams(window.location.search).get('activeTabIsInternal') === '1');
  const [activeTabTitle] = useState(() => new URLSearchParams(window.location.search).get('activeTabTitle') || '');
  const [activeTabFavicon] = useState(() => {
    const fav = new URLSearchParams(window.location.search).get('activeTabFavicon') || null;
    return fav === 'null' ? null : fav;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const createInternalTab = async (url: string) => {
    try {
      await window.bridge.requestNewTab(url);
      window.close();
    } catch (err) {
      console.error('[BrowserMenuWindow] createInternalTab failed:', err);
    }
  };

  const handleExit = async () => {
    try {
      const tabs = await window.bridge.getAllTabs();
      const settings = await window.bridge.getSettings();
      if (settings.confirmCloseMultipleTabs && tabs.length > 1) {
        if (confirm(`Close all tabs? You are about to close ${tabs.length} tabs.`)) {
          window.bridge.windowClose();
        }
      } else {
        window.bridge.windowClose();
      }
    } catch (err) {
      console.error('[BrowserMenuWindow] handleExit failed:', err);
      window.bridge.windowClose();
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated/98 py-1.5 shadow-soft-xl ring-1 ring-black/5 dark:ring-white/10">
      <Item icon={<Plus size={14} />} label="New tab" shortcut="Ctrl+T" onSelect={() => createInternalTab('chrome://newtab')} />
      <Item icon={<Eye size={14} />} label="New incognito window" shortcut="Ctrl+Shift+N" onSelect={() => { window.bridge.newIncognitoWindow(); window.close(); }} />
      <Separator />
      <Item icon={<History size={14} />} label="History" shortcut="Ctrl+H" onSelect={() => createInternalTab('chrome://history')} />
      <Item icon={<Download size={14} />} label="Downloads" shortcut="Ctrl+J" onSelect={() => createInternalTab('chrome://downloads')} />
      <Item icon={<Terminal size={14} />} label={window.bridge.platform === 'win32' ? 'Open Command Prompt' : 'Open Terminal'} onSelect={() => createInternalTab('chrome://terminal')} />
      <Item icon={<Code size={14} />} label="Developer tools" shortcut="Ctrl+Shift+I" disabled={!activeTabId} onSelect={() => { if (activeTabId) { const devtoolsUrl = `chrome://devtools?tabId=${activeTabId}`; window.bridge.requestNewTab(devtoolsUrl); window.close(); } }} />
      <Item icon={<Eye size={14} />} label="View page source" shortcut="Ctrl+U" disabled={!activeTabId || activeTabIsInternal} onSelect={async () => { if (activeTabId) { const sourceUrl = `chrome://view-source/?url=${encodeURIComponent(activeTabUrl)}&targetTabId=${activeTabId}`; await window.bridge.requestNewTab(sourceUrl); window.close(); } }} />
      <Item icon={<Printer size={14} />} label="Print..." shortcut="Ctrl+P" disabled={!activeTabId} onSelect={() => { if (activeTabId) { window.bridge.print(activeTabId); window.close(); } }} />
      <Item icon={<Monitor size={14} />} label="Install page as an app..." disabled={!activeTabId || activeTabIsInternal} onSelect={() => { if (activeTabId) { window.bridge.showPwaInstallPrompt({ url: activeTabUrl, title: activeTabTitle, favicon: activeTabFavicon }); window.close(); } }} />
      <Separator />
      <Item icon={<Key size={14} />} label="Password manager" onSelect={() => createInternalTab('chrome://passwords')} />
      <Item icon={<Fingerprint size={14} />} label="Passkeys" onSelect={() => createInternalTab('chrome://passkeys')} />
      <Item icon={<CreditCard size={14} />} label="Autofill" onSelect={() => createInternalTab('chrome://autofill')} />
      <Item icon={<Settings size={14} />} label="Settings" shortcut="Ctrl+," onSelect={() => createInternalTab('chrome://settings')} />
      <Separator />
      <Item icon={<Puzzle size={14} />} label="Extensions" onSelect={() => createInternalTab('chrome://extensions')} />
      <Item icon={<ShoppingCart size={14} />} label="Chrome Web Store" onSelect={() => createInternalTab('chrome://webstore')} />
      <Separator />
      <Item icon={<HelpCircle size={14} />} label="Help" disabled />
      <Item icon={<X size={14} />} label="Exit" onSelect={handleExit} />
    </div>
  );
}

function Item({
  icon,
  label,
  shortcut,
  disabled,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onSelect?: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm transition-colors duration-100',
        'disabled:cursor-not-allowed disabled:opacity-40',
        !disabled && 'hover:bg-surface-hover',
      )}
    >
      <span className="flex w-4 flex-none justify-center text-text-secondary">{icon}</span>
      <span className="flex-1 truncate text-text-primary">{label}</span>
      {shortcut && <span className="font-mono text-2xs text-text-muted">{shortcut}</span>}
    </button>
  );
}

function Separator() {
  return <div className="mx-2 my-1 h-px bg-border-subtle/60" />;
}
