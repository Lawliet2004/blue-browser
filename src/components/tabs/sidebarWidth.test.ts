import { describe, it, expect } from 'vitest';
import {
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_COLLAPSE_SNAP_THRESHOLD,
  clampSidebarWidth,
  isCollapsedWidth,
  targetWidthFor,
} from './sidebarWidth';

describe('sidebarWidth', () => {
  it('snaps to the collapsed rail at/below the threshold', () => {
    expect(clampSidebarWidth(0)).toBe(SIDEBAR_COLLAPSED_WIDTH);
    expect(clampSidebarWidth(SIDEBAR_COLLAPSE_SNAP_THRESHOLD)).toBe(SIDEBAR_COLLAPSED_WIDTH);
  });

  it('clamps into the expanded min..max band', () => {
    expect(clampSidebarWidth(SIDEBAR_COLLAPSE_SNAP_THRESHOLD + 1)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(150)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(300)).toBe(300);
    expect(clampSidebarWidth(10000)).toBe(SIDEBAR_MAX_WIDTH);
  });

  it('isCollapsedWidth follows the snap threshold', () => {
    expect(isCollapsedWidth(SIDEBAR_COLLAPSED_WIDTH)).toBe(true);
    expect(isCollapsedWidth(SIDEBAR_COLLAPSE_SNAP_THRESHOLD)).toBe(true);
    expect(isCollapsedWidth(SIDEBAR_COLLAPSE_SNAP_THRESHOLD + 1)).toBe(false);
    expect(isCollapsedWidth(SIDEBAR_MIN_WIDTH)).toBe(false);
  });

  it('targetWidthFor resolves collapsed vs expanded', () => {
    expect(targetWidthFor(true, 300)).toBe(SIDEBAR_COLLAPSED_WIDTH);
    expect(targetWidthFor(false, 300)).toBe(300);
  });
});
