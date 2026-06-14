import { describe, it, expect } from 'vitest';
import { buildAccentPalette } from './accent';

describe('buildAccentPalette', () => {
  it('generates 10 shades (50-900)', () => {
    const palette = buildAccentPalette('#1a73e8');
    expect(palette['--accent-50']).toBeTruthy();
    expect(palette['--accent-100']).toBeTruthy();
    expect(palette['--accent-200']).toBeTruthy();
    expect(palette['--accent-300']).toBeTruthy();
    expect(palette['--accent-400']).toBeTruthy();
    expect(palette['--accent-500']).toBeTruthy();
    expect(palette['--accent-600']).toBeTruthy();
    expect(palette['--accent-700']).toBeTruthy();
    expect(palette['--accent-800']).toBeTruthy();
    expect(palette['--accent-900']).toBeTruthy();
  });

  it('returns space-separated RGB values', () => {
    const palette = buildAccentPalette('#ff0000');
    expect(palette['--accent-500']).toBe('255 0 0');
  });

  it('handles 3-digit hex', () => {
    const palette = buildAccentPalette('#f00');
    expect(palette['--accent-500']).toBe('255 0 0');
  });

  it('handles different colors', () => {
    const blue = buildAccentPalette('#0000ff');
    expect(blue['--accent-500']).toBe('0 0 255');
    const green = buildAccentPalette('#00ff00');
    expect(green['--accent-500']).toBe('0 255 0');
  });

  it('generates lighter and darker shades', () => {
    const palette = buildAccentPalette('#888888');
    // Parse the 500 shade
    const [r500] = palette['--accent-500'].split(' ').map(Number);
    const [r100] = palette['--accent-100'].split(' ').map(Number);
    const [r900] = palette['--accent-900'].split(' ').map(Number);
    // 100 should be lighter (closer to 255)
    expect(r100).toBeGreaterThan(r500);
    // 900 should be darker (closer to 0)
    expect(r900).toBeLessThan(r500);
  });
});
