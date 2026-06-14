import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import { DEFAULT_SETTINGS, type AppSettings, type SearchEngine } from '@shared/settings-types';
import { useSettingsStore, startSystemThemeListener } from './settingsStore';

describe('Settings Store', () => {
  const mockSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    theme: 'dark',
    accentColor: '#00ff00',
    searchEngineId: 'duckduckgo',
    fontSize: 'large',
  };

  beforeAll(() => {
    (global as any).window = global.window || {};
    
    // Mock matchMedia
    (global.window as any).matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    (global.window as any).bridge = {
      getSettings: vi.fn().mockResolvedValue(mockSettings),
      setSetting: vi.fn().mockResolvedValue(undefined),
      resetSettings: vi.fn().mockResolvedValue(DEFAULT_SETTINGS),
    };

    // Mock document.documentElement classList
    const classList = {
      toggle: vi.fn(),
      remove: vi.fn(),
      add: vi.fn(),
    };
    (global as any).document = {
      documentElement: {
        classList,
        style: {
          setProperty: vi.fn(),
        },
      },
    } as any;
  });

  beforeEach(() => {
    useSettingsStore.setState({ settings: DEFAULT_SETTINGS, loaded: false });
    vi.clearAllMocks();
  });

  it('starts with defaults', () => {
    expect(useSettingsStore.getState().settings).toEqual(DEFAULT_SETTINGS);
    expect(useSettingsStore.getState().loaded).toBe(false);
  });

  it('refresh loads settings and applies them', async () => {
    await useSettingsStore.getState().refresh();
    expect(window.bridge.getSettings).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().settings.theme).toBe('dark');
    expect(useSettingsStore.getState().loaded).toBe(true);

    // Verify document root was modified
    const root = document.documentElement;
    expect(root.classList.toggle).toHaveBeenCalledWith('dark', true);
    expect(root.classList.add).toHaveBeenCalledWith('fs-large');
  });

  it('set updates a specific setting and persists it', async () => {
    await useSettingsStore.getState().set('theme', 'light');
    expect(useSettingsStore.getState().settings.theme).toBe('light');
    expect(window.bridge.setSetting).toHaveBeenCalledWith('theme', 'light');

    const root = document.documentElement;
    expect(root.classList.toggle).toHaveBeenCalledWith('dark', false);
  });

  it('reset reverts settings to defaults', async () => {
    await useSettingsStore.getState().reset();
    expect(useSettingsStore.getState().settings).toEqual(DEFAULT_SETTINGS);
    expect(window.bridge.resetSettings).toHaveBeenCalledTimes(1);
  });

  it('searchEngine returns the active search engine', () => {
    const store = useSettingsStore.getState();
    const activeEngine = store.searchEngine();
    expect(activeEngine.id).toBe('google'); // Default engine id

    // Set custom/different engine
    useSettingsStore.setState({
      settings: { ...DEFAULT_SETTINGS, searchEngineId: 'duckduckgo' }
    });
    const updatedEngine = useSettingsStore.getState().searchEngine();
    expect(updatedEngine.id).toBe('duckduckgo');
  });

  it('allEngines returns both builtin and custom engines', () => {
    const customEngine: SearchEngine = {
      id: 'custom',
      name: 'Custom',
      url: 'https://custom.com?q=%s',
      keyword: 'custom',
      builtin: false,
    };
    
    useSettingsStore.setState({
      settings: { ...DEFAULT_SETTINGS, customSearchEngines: [customEngine] }
    });

    const all = useSettingsStore.getState().allEngines();
    expect(all.some(e => e.id === 'custom')).toBe(true);
    expect(all.some(e => e.id === 'google')).toBe(true);
  });

  it('startSystemThemeListener initializes and returns cleanup', () => {
    const cleanup = startSystemThemeListener();
    expect(typeof cleanup).toBe('function');
    
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    expect(mq.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));

    cleanup();
    expect(mq.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
