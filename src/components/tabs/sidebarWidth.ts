// Pure sidebar-width geometry — single source of truth for the vertical tab
// strip. Kept dependency-free so it can be unit-tested without React/Framer.

/** Brave-identical rail dimensions. */
export const SIDEBAR_COLLAPSED_WIDTH = 52;
export const SIDEBAR_MIN_WIDTH = 220;
export const SIDEBAR_MAX_WIDTH = 360;
/** Below this px while dragging, snap to the collapsed rail. */
export const SIDEBAR_COLLAPSE_SNAP_THRESHOLD = 120;

/** Clamp a raw drag width to a legal sidebar width (collapsed | min..max). */
export function clampSidebarWidth(width: number): number {
  if (width <= SIDEBAR_COLLAPSE_SNAP_THRESHOLD) return SIDEBAR_COLLAPSED_WIDTH;
  if (width < SIDEBAR_MIN_WIDTH) return SIDEBAR_MIN_WIDTH;
  if (width > SIDEBAR_MAX_WIDTH) return SIDEBAR_MAX_WIDTH;
  return width;
}

/** Whether a given visual width should render the icon-only rail. */
export function isCollapsedWidth(width: number): boolean {
  return width <= SIDEBAR_COLLAPSE_SNAP_THRESHOLD;
}

/** Resolve the target width for the current collapsed/expanded setting. */
export function targetWidthFor(collapsed: boolean, expandedWidth: number): number {
  return collapsed ? SIDEBAR_COLLAPSED_WIDTH : expandedWidth;
}
