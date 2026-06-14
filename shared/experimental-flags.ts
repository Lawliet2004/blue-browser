export interface ExperimentalFlag {
  id: string;
  name: string;
  description: string;
  defaultValue: boolean;
  /** Only show on these platforms; undefined = all */
  platforms?: NodeJS.Platform[];
  /** Requires restart to take effect */
  requiresRestart: boolean;
}

export const EXPERIMENTAL_FLAGS: ExperimentalFlag[] = [
  {
    id: 'hardware-acceleration',
    name: 'Hardware acceleration',
    description: 'Use the GPU to accelerate rendering and compositing. Disable if you experience visual artifacts or crashes.',
    defaultValue: true,
    requiresRestart: true,
  },
  {
    id: 'tab-discarding',
    name: 'Aggressive tab discarding',
    description: 'Discard idle tabs more aggressively to free memory. May cause tabs to reload when switching to them.',
    defaultValue: false,
    requiresRestart: false,
  },
  {
    id: 'smooth-scrolling',
    name: 'Smooth scrolling',
    description: 'Enable smooth scrolling animations on all pages for a more fluid browsing experience.',
    defaultValue: true,
    requiresRestart: false,
  },
  {
    id: 'experimental-ai',
    name: 'Experimental AI features',
    description: 'Enable experimental AI-powered features including page summarization, smart tab grouping, and contextual suggestions.',
    defaultValue: false,
    requiresRestart: false,
  },
  {
    id: 'dark-mode-force',
    name: 'Force dark mode on all sites',
    description: 'Automatically apply a dark color scheme to all websites, even those without native dark mode support.',
    defaultValue: false,
    requiresRestart: false,
  },
  {
    id: 'side-panel-v2',
    name: 'Side Panel v2 (Experimental)',
    description: 'Enable the redesigned side panel with improved layout, animations, and peek-in support.',
    defaultValue: false,
    requiresRestart: false,
  },
  {
    id: 'extensions-experimental-apis',
    name: 'Experimental Extension APIs',
    description: 'Enable experimental Chrome Extension APIs that are still under development.',
    defaultValue: false,
    requiresRestart: false,
  },
  {
    id: 'tab-sleep-aggressive',
    name: 'Aggressive tab sleeping',
    description: 'Sleep background tabs immediately when they lose focus, rather than waiting for the timeout.',
    defaultValue: false,
    requiresRestart: false,
  },
];

export function getFlag(id: string): ExperimentalFlag | undefined {
  return EXPERIMENTAL_FLAGS.find(f => f.id === id);
}
