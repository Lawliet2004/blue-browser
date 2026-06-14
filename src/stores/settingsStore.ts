import { create } from 'zustand';
import { useMemo } from 'react';
import { DEFAULT_SETTINGS, BUILTIN_SEARCH_ENGINES, type AppSettings, type SearchEngine } from '@shared/settings-types';
import { applyAccentColor } from '@/lib/accent';

interface SettingsState {
  settings: AppSettings;
  loaded: boolean;
  refresh: () => Promise<void>;
  set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
  reset: () => Promise<void>;
  searchEngine: () => SearchEngine;
  allEngines: () => SearchEngine[];
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,

  refresh: async () => {
    try {
      const settings = await window.bridge.getSettings();
      set({ settings, loaded: true });
      applyAppSettings(settings);
    } catch (err) {
      console.error('Failed to load settings, using defaults:', err);
      set({ loaded: true });
      applyAppSettings(DEFAULT_SETTINGS);
    }
  },

  set: async (key, value) => {
    try {
      await window.bridge.setSetting(key, value);
      const newSettings = { ...get().settings, [key]: value };
      set({ settings: newSettings });
      applyAppSettings(newSettings);
    } catch (err) {
      console.error(`Failed to set setting "${key}":`, err);
    }
  },

  reset: async () => {
    try {
      const settings = await window.bridge.resetSettings();
      set({ settings });
      applyAppSettings(settings);
    } catch (err) {
      console.error('Failed to reset settings:', err);
      set({ settings: DEFAULT_SETTINGS });
      applyAppSettings(DEFAULT_SETTINGS);
    }
  },

  searchEngine: () => {
    const all = get().allEngines();
    return all.find((e) => e.id === get().settings.searchEngineId) || all[0];
  },

  allEngines: () => [...BUILTIN_SEARCH_ENGINES, ...(get().settings.customSearchEngines || [])],
}));

let settingsListenerCleanup: (() => void) | null = null;

export function startSettingsListener(): () => void {
  if (settingsListenerCleanup) return settingsListenerCleanup;
  if (typeof window === 'undefined' || !window.bridge) return () => {};

  settingsListenerCleanup = window.bridge.onSettingsChanged((settings) => {
    useSettingsStore.setState({ settings });
    applyAppSettings(settings);
  });

  return settingsListenerCleanup;
}

let systemThemeListenerCleanup: (() => void) | null = null;

export function startSystemThemeListener(): () => void {
  if (systemThemeListenerCleanup) return systemThemeListenerCleanup;
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};

  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const handleChange = () => {
    const s = useSettingsStore.getState().settings;
    if (s.theme === 'system') applyAppSettings(s);
  };

  mq.addEventListener('change', handleChange);
  systemThemeListenerCleanup = () => {
    mq.removeEventListener('change', handleChange);
    systemThemeListenerCleanup = null;
  };

  return systemThemeListenerCleanup;
}

/**
 * Apply theme, accent, font, and accessibility settings to the document root.
 * Called after every settings load + change for live preview.
 */
function applyAppSettings(s: AppSettings): void {
  const root = document.documentElement;

  // Theme
  const isDark =
    s.theme === 'dark' ||
    (s.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', isDark);

  // Accent color
  applyAccentColor(s.accentColor);

  // Font family
  root.classList.remove('ff-system', 'ff-serif', 'ff-mono');
  if (s.fontFamily === 'system') root.classList.add('ff-system');
  else if (s.fontFamily === 'serif') root.classList.add('ff-serif');
  else if (s.fontFamily === 'mono') root.classList.add('ff-mono');

  // Font size
  root.classList.remove('fs-small', 'fs-medium', 'fs-large', 'fs-xlarge');
  root.classList.add(`fs-${s.fontSize}`);

  // Accessibility
  root.classList.toggle('reduce-motion', s.reduceMotion);
  root.classList.toggle('high-contrast', s.highContrast);

  // Cursor size
  root.classList.remove('cursor-medium', 'cursor-large', 'cursor-xlarge');
  if (s.cursorSize && s.cursorSize !== 'default') {
    root.classList.add(`cursor-${s.cursorSize}`);
  }

  // Glass effect
  root.style.setProperty('--shell-blur', `${s.shellBlurAmount ?? 12}px`);
  root.style.setProperty('--shell-opacity', String((s.shellOpacity ?? 95) / 100));
}

export function useSearchEngine() {
  const searchEngineId = useSettingsStore((s) => s.settings.searchEngineId);
  const customSearchEngines = useSettingsStore((s) => s.settings.customSearchEngines);
  return useMemo(() => {
    const all = [...BUILTIN_SEARCH_ENGINES, ...(customSearchEngines || [])];
    return all.find((e) => e.id === searchEngineId) || all[0];
  }, [searchEngineId, customSearchEngines]);
}

