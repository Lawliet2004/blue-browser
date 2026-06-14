import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, waitFor } from '@testing-library/react';

// Stub the heavy subtree — this suite only exercises App's own hook ordering
// and mode routing, not the children.
vi.mock('./components/layout/BrowserShell', () => ({ BrowserShell: () => <div data-testid="browser-shell" /> }));
vi.mock('./components/shared/PwaInstallModal', () => ({ PwaInstallModal: () => null }));
vi.mock('./components/shared/ScreenSharePickerModal', () => ({ ScreenSharePickerModal: () => null }));
vi.mock('./components/shared/DeviceChooserModal', () => ({ DeviceChooserModal: () => null }));
vi.mock('./components/shared/TaskManagerView', () => ({ TaskManagerView: () => <div data-testid="task-manager" /> }));
vi.mock('./components/toolbar/MemoryPopoverView', () => ({ MemoryPopoverView: () => <div data-testid="memory-popup" /> }));
vi.mock('./hooks/useKeyboardShortcuts', () => ({ useKeyboardShortcuts: () => {} }));

import { App } from './App';
import { useSettingsStore } from './stores/settingsStore';

beforeEach(() => {
  if (!window.matchMedia) {
    (window as any).matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
  }
  Object.assign((window as any).bridge, {
    getTabGroups: async () => [],
    getTabsForWindow: async () => [],
    getSessionTabs: async () => [],
    saveSessionTabs: async () => {},
    getShortcuts: async () => [],
    onSettingsChanged: () => () => {},
    onPasswordsPromptSave: () => () => {},
    onPasskeyPromptSave: () => () => {},
    onPasskeyPromptSelect: () => () => {},
    onAutofillPromptSaveAddress: () => () => {},
    onAutofillPromptSavePayment: () => () => {},
    onShowPwaInstallPrompt: () => () => {},
    onScreenShareRequest: () => () => {},
  });
  window.location.hash = '';
});
afterEach(() => {
  cleanup();
  useSettingsStore.setState({ loaded: false });
});

describe('App hook ordering & mode routing', () => {
  it('renders the shell once settings are loaded (no hook-order crash)', async () => {
    useSettingsStore.setState({ loaded: true });
    await act(async () => { render(<App />); });
    await waitFor(() => expect(screen.getByTestId('browser-shell')).toBeInTheDocument());
  });

  it('survives the settings loading -> loaded transition without a hooks mismatch', async () => {
    useSettingsStore.setState({ loaded: false });
    let rerender: (ui: React.ReactElement) => void = () => {};
    await act(async () => { ({ rerender } = render(<App />)); });
    // Flip loaded=true — before the fix this changed the hook count and threw.
    await act(async () => { useSettingsStore.setState({ loaded: true }); rerender(<App />); });
    await waitFor(() => expect(screen.getByTestId('browser-shell')).toBeInTheDocument());
  });

  it('routes to the memory popup without invoking the main boot path', async () => {
    window.location.hash = '#memory-popup';
    await act(async () => { render(<App />); });
    expect(screen.getByTestId('memory-popup')).toBeInTheDocument();
  });

  it('still boots to a usable shell when a non-critical boot IPC call fails', async () => {
    useSettingsStore.setState({ loaded: true });
    (window as any).bridge.getTabsForWindow = async () => { throw new Error('ipc down'); };
    (window as any).bridge.getTabGroups = async () => { throw new Error('ipc down'); };
    await act(async () => { render(<App />); });
    // Degrades gracefully: the shell renders rather than the "Failed to start" screen.
    await waitFor(() => expect(screen.getByTestId('browser-shell')).toBeInTheDocument());
    expect(screen.queryByText('Failed to start')).not.toBeInTheDocument();
  });
});
