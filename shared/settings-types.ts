// App-wide settings persisted in SQLite.

export type ThemeMode = 'light' | 'dark' | 'system';
export type FontSize = 'small' | 'medium' | 'large' | 'xlarge';
export type FontFamily = 'inter' | 'system' | 'serif' | 'mono';
export type TabStyle = 'default' | 'compact' | 'rounded';
export type TabLayout = 'horizontal' | 'vertical';
export type StartupMode = 'newtab' | 'continue' | 'specific';

export interface SearchEngine {
  id: string;
  name: string;
  url: string; // e.g. 'https://www.google.com/search?q=%s'
  keyword?: string;
  builtin: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar?: string; // base64 or URL
  avatarColor?: string; // hex color for the avatar background circle
  email?: string;
  isSyncEnabled: boolean;
}

export interface AppSettings {
  // Appearance
  theme: ThemeMode;
  accentColor: string; // hex
  fontFamily: FontFamily;
  fontSize: FontSize;
  pageZoom: number; // 0.5 — 2.0
  tabStyle: TabStyle;
  tabLayout: TabLayout;
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  showBookmarksBar: boolean;
  showHomeButton: boolean;
  ntpBackground: string; // 'default' | 'gradient-1' ... | 'image:<base64>' | hex color
  ntpShowShortcuts: boolean;
  ntpShortcutMode: 'custom' | 'mostVisited';
  ntpShowCards: boolean;

  // NTP Widgets
  ntpShowClock: boolean;
  ntpShowDate: boolean;
  ntpShowGreeting: boolean;
  ntpShowRecentTabs: boolean;
  ntpShowBookmarks: boolean;
  ntpShowReadingList: boolean;
  ntpShowNotes: boolean;

  // Search
  searchEngineId: string; // references SearchEngine.id
  customSearchEngines: SearchEngine[];

  // Startup
  startupMode: StartupMode;
  startupUrls: string[];
  homepage: string;

  // Privacy
  doNotTrack: boolean;
  blockThirdPartyCookies: boolean;
  safeBrowsing: 'standard' | 'enhanced' | 'off';
  httpsOnlyMode: boolean;
  adBlockingEnabled: boolean;
  drmEnabled: boolean;
  fingerprintingProtection: boolean;
  clearDataOnExit: boolean;
  torIntegration: boolean;
  walletIntegration: boolean;

  // Downloads
  downloadLocation: string;
  askWhereToSave: boolean;

  // Accessibility
  reduceMotion: boolean;
  highContrast: boolean;
  liveCaption: boolean;

  // System
  backgroundAppsEnabled: boolean;
  hardwareAccelerationEnabled: boolean;

  // Performance / memory
  /** Sleep (discard) inactive tabs to free memory after a timeout. */
  tabSleepEnabled: boolean;
  /** Inactivity minutes before a background tab is auto-discarded. */
  tabSleepTimeoutMinutes: number;
  /** Discard least-recently-used tabs when total memory exceeds the threshold. */
  memoryAutoDiscardEnabled: boolean;
  /** Threshold in MB above which auto-discard fires. */
  memoryAutoDiscardThresholdMB: number;
  memoryDiscardExceptions: string[];

  // Passwords
  passwordSaveEnabled: boolean;
  passwordAutoSignIn: boolean;
  passwordCheckWarning: boolean;

  // Profiles
  activeProfileId: string;
  profiles: UserProfile[];

  // Sync
  syncEnabled: boolean;
  syncServerUrl: string;
  syncEverything: boolean;
  syncBookmarks: boolean;
  syncHistory: boolean;
  syncPasswords: boolean;
  syncSettings: boolean;
  syncExtensions: boolean;
  syncThemes: boolean;
  syncTabs: boolean;

  // Safe Browsing
  safeBrowsingApiKey: string;

  // Autofill
  autofillAddressesEnabled: boolean;
  autofillPaymentsEnabled: boolean;

  // AI settings
  aiProvider: 'openai' | 'anthropic';
  aiApiKey: string;
  aiModel: string;

  // Glass effect
  shellBlurAmount: number;
  shellOpacity: number;

  // Spellcheck
  spellcheckEnabled: boolean;
  spellcheckLanguages: string[];

  // Experimental flags
  experimentalFlags: Record<string, boolean>;

  // Tabs / hover
  showTabPreviewsOnHover: boolean;
  collapseSidebarOnStartup: boolean;
  confirmCloseMultipleTabs: boolean;
  verticalTabScrollBehavior: 'scroll' | 'shrink';

  // Languages / translate
  uiLanguage: string;
  offerToTranslate: boolean;

  // Accessibility / visual
  showTooltips: boolean;
  cursorSize: 'default' | 'medium' | 'large' | 'xlarge';
}

export const BUILTIN_SEARCH_ENGINES: SearchEngine[] = [
  { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s', keyword: 'google.com', builtin: true },
  { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=%s', keyword: 'bing.com', builtin: true },
  { id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s', keyword: 'duckduckgo.com', builtin: true },
  { id: 'yahoo', name: 'Yahoo', url: 'https://search.yahoo.com/search?p=%s', keyword: 'yahoo.com', builtin: true },
  { id: 'ecosia', name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s', keyword: 'ecosia.org', builtin: true },
  { id: 'brave', name: 'Brave Search', url: 'https://search.brave.com/search?q=%s', keyword: 'search.brave.com', builtin: true },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  accentColor: '#1a73e8',
  fontFamily: 'inter',
  fontSize: 'medium',
  pageZoom: 1.0,
  tabStyle: 'default',
  tabLayout: 'vertical',
  sidebarWidth: 276,
  sidebarCollapsed: false,
  showBookmarksBar: false,
  showHomeButton: true,
  ntpBackground: 'default',
  ntpShowShortcuts: true,
  ntpShortcutMode: 'custom',
  ntpShowCards: false,
  ntpShowClock: true,
  ntpShowDate: true,
  ntpShowGreeting: true,
  ntpShowRecentTabs: true,
  ntpShowBookmarks: false,
  ntpShowReadingList: false,
  ntpShowNotes: false,
  searchEngineId: 'google',
  customSearchEngines: [],
  startupMode: 'newtab',
  startupUrls: [],
  homepage: 'chrome://newtab',
  doNotTrack: false,
  blockThirdPartyCookies: false,
  safeBrowsing: 'standard',
  httpsOnlyMode: false,
  adBlockingEnabled: false,
  drmEnabled: true,
  fingerprintingProtection: false,
  clearDataOnExit: false,
  torIntegration: false,
  walletIntegration: false,
  downloadLocation: '',
  askWhereToSave: false,
  reduceMotion: false,
  highContrast: false,
  liveCaption: false,
  backgroundAppsEnabled: true,
  hardwareAccelerationEnabled: true,

  // Performance defaults — tabs sleep after 2 hours of inactivity which is
  // conservative enough to feel invisible day-to-day, and 1500 MB total caps
  // the browser well below Chrome's typical footprint.
  tabSleepEnabled: true,
  tabSleepTimeoutMinutes: 120,
  memoryAutoDiscardEnabled: true,
  memoryAutoDiscardThresholdMB: 3000,
  memoryDiscardExceptions: [],

  // Passwords
  passwordSaveEnabled: true,
  passwordAutoSignIn: true,
  passwordCheckWarning: true,

  // Profiles
  activeProfileId: 'default',
  profiles: [
    { id: 'default', name: 'Person 1', avatarColor: '#4285f4', isSyncEnabled: false }
  ],
  syncEnabled: false,
  syncServerUrl: 'http://localhost:3000',
  syncEverything: true,
  syncBookmarks: true,
  syncHistory: true,
  syncPasswords: true,
  syncSettings: true,
  syncExtensions: true,
  syncThemes: true,
  syncTabs: true,
  safeBrowsingApiKey: '',
  autofillAddressesEnabled: true,
  autofillPaymentsEnabled: true,
  aiProvider: 'openai',
  aiApiKey: '',
  aiModel: 'gpt-4o-mini',
  shellBlurAmount: 12,
  shellOpacity: 95,
  spellcheckEnabled: true,
  spellcheckLanguages: ['en-US'],
  experimentalFlags: {},

  // Tabs / hover defaults
  showTabPreviewsOnHover: true,
  collapseSidebarOnStartup: false,
  confirmCloseMultipleTabs: true,
  verticalTabScrollBehavior: 'scroll',

  // Languages / translate defaults
  uiLanguage: 'en-US',
  offerToTranslate: true,

  // Accessibility / visual defaults
  showTooltips: true,
  cursorSize: 'default',
};

export const SPELLCHECK_LANGUAGES = [
  { code: 'en-US', name: 'English (US)' },
  { code: 'en-GB', name: 'English (UK)' },
  { code: 'en-AU', name: 'English (Australia)' },
  { code: 'en-CA', name: 'English (Canada)' },
  { code: 'af', name: 'Afrikaans' },
  { code: 'sq', name: 'Albanian' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hy', name: 'Armenian' },
  { code: 'az', name: 'Azerbaijani' },
  { code: 'eu', name: 'Basque' },
  { code: 'be', name: 'Belarusian' },
  { code: 'bn', name: 'Bengali' },
  { code: 'bg', name: 'Bulgarian' },
  { code: 'ca', name: 'Catalan' },
  { code: 'zh-CN', name: 'Chinese (Simplified)' },
  { code: 'zh-TW', name: 'Chinese (Traditional)' },
  { code: 'hr', name: 'Croatian' },
  { code: 'cs', name: 'Czech' },
  { code: 'da', name: 'Danish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'eo', name: 'Esperanto' },
  { code: 'et', name: 'Estonian' },
  { code: 'fil', name: 'Filipino' },
  { code: 'fi', name: 'Finnish' },
  { code: 'fr', name: 'French' },
  { code: 'gl', name: 'Galician' },
  { code: 'ka', name: 'Georgian' },
  { code: 'de', name: 'German' },
  { code: 'el', name: 'Greek' },
  { code: 'gu', name: 'Gujarati' },
  { code: 'ht', name: 'Haitian Creole' },
  { code: 'ha', name: 'Hausa' },
  { code: 'he', name: 'Hebrew' },
  { code: 'hi', name: 'Hindi' },
  { code: 'hu', name: 'Hungarian' },
  { code: 'is', name: 'Icelandic' },
  { code: 'ig', name: 'Igbo' },
  { code: 'id', name: 'Indonesian' },
  { code: 'ga', name: 'Irish' },
  { code: 'it', name: 'Italian' },
  { code: 'ja', name: 'Japanese' },
  { code: 'jv', name: 'Javanese' },
  { code: 'kn', name: 'Kannada' },
  { code: 'kk', name: 'Kazakh' },
  { code: 'km', name: 'Khmer' },
  { code: 'rw', name: 'Kinyarwanda' },
  { code: 'ko', name: 'Korean' },
  { code: 'ky', name: 'Kyrgyz' },
  { code: 'lo', name: 'Lao' },
  { code: 'lv', name: 'Latvian' },
  { code: 'lt', name: 'Lithuanian' },
  { code: 'lb', name: 'Luxembourgish' },
  { code: 'mk', name: 'Macedonian' },
  { code: 'mg', name: 'Malagasy' },
  { code: 'ms', name: 'Malay' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'mt', name: 'Maltese' },
  { code: 'mi', name: 'Maori' },
  { code: 'mr', name: 'Marathi' },
  { code: 'mn', name: 'Mongolian' },
  { code: 'ne', name: 'Nepali' },
  { code: 'no', name: 'Norwegian' },
  { code: 'ny', name: 'Nyanja' },
  { code: 'or', name: 'Odia' },
  { code: 'ps', name: 'Pashto' },
  { code: 'fa', name: 'Persian' },
  { code: 'pl', name: 'Polish' },
  { code: 'pt-BR', name: 'Portuguese (Brazil)' },
  { code: 'pt-PT', name: 'Portuguese (Portugal)' },
  { code: 'pa', name: 'Punjabi' },
  { code: 'ro', name: 'Romanian' },
  { code: 'ru', name: 'Russian' },
  { code: 'sm', name: 'Samoan' },
  { code: 'gd', name: 'Scottish Gaelic' },
  { code: 'sr', name: 'Serbian' },
  { code: 'sn', name: 'Shona' },
  { code: 'sd', name: 'Sindhi' },
  { code: 'si', name: 'Sinhala' },
  { code: 'sk', name: 'Slovak' },
  { code: 'sl', name: 'Slovenian' },
  { code: 'so', name: 'Somali' },
  { code: 'st', name: 'Southern Sotho' },
  { code: 'es', name: 'Spanish' },
  { code: 'su', name: 'Sundanese' },
  { code: 'sw', name: 'Swahili' },
  { code: 'sv', name: 'Swedish' },
  { code: 'tg', name: 'Tajik' },
  { code: 'ta', name: 'Tamil' },
  { code: 'tt', name: 'Tatar' },
  { code: 'te', name: 'Telugu' },
  { code: 'th', name: 'Thai' },
  { code: 'tr', name: 'Turkish' },
  { code: 'tk', name: 'Turkmen' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'ur', name: 'Urdu' },
  { code: 'ug', name: 'Uyghur' },
  { code: 'uz', name: 'Uzbek' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'cy', name: 'Welsh' },
  { code: 'xh', name: 'Xhosa' },
  { code: 'yi', name: 'Yiddish' },
  { code: 'yo', name: 'Yoruba' },
  { code: 'zu', name: 'Zulu' },
];

export const ACCENT_PRESETS = [
  { name: 'Blue', value: '#1a73e8' },
  { name: 'Charcoal', value: '#5f6368' },
  { name: 'Steel blue', value: '#315c9b' },
  { name: 'Periwinkle', value: '#56627f' },
  { name: 'Slate', value: '#455a64' },
  { name: 'Teal', value: '#00796b' },
  { name: 'Green', value: '#2e7d32' },
  { name: 'Sage', value: '#65745c' },
  { name: 'Gold', value: '#9a7b00' },
  { name: 'Orange', value: '#a14f00' },
  { name: 'Brown', value: '#795548' },
  { name: 'Rose', value: '#ad4261' },
  { name: 'Mauve', value: '#6d4c52' },
  { name: 'Magenta', value: '#8e3f84' },
  { name: 'Purple', value: '#6f4bb2' },
  { name: 'Cyan', value: '#008ca8' },
] as const;
