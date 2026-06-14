/**
 * Convert a hex accent color (e.g. "#1a73e8") into a 10-shade palette
 * stored as space-separated R G B (so Tailwind's <alpha-value> works).
 *
 * The technique: blend the source color toward white for lighter shades
 * (50–400) and toward black for darker shades (600–900), with 500 as the
 * source. Produces visually balanced shades for any brand color.
 */
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const num = parseInt(v, 16);
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

function blend([r, g, b]: number[], [tr, tg, tb]: number[], t: number): [number, number, number] {
  return [
    Math.round(r + (tr - r) * t),
    Math.round(g + (tg - g) * t),
    Math.round(b + (tb - b) * t),
  ];
}

export function buildAccentPalette(hex: string): Record<string, string> {
  const base = hexToRgb(hex);
  const white: [number, number, number] = [255, 255, 255];
  const black: [number, number, number] = [0, 0, 0];

  const stops: [number, number][] = [
    [50, 0.92],
    [100, 0.82],
    [200, 0.65],
    [300, 0.45],
    [400, 0.22],
  ];
  const dark: [number, number][] = [
    [600, 0.18],
    [700, 0.32],
    [800, 0.46],
    [900, 0.6],
  ];
  const palette: Record<string, string> = {};
  for (const [n, t] of stops) {
    const [r, g, b] = blend(base, white, t);
    palette[`--accent-${n}`] = `${r} ${g} ${b}`;
  }
  palette['--accent-500'] = `${base[0]} ${base[1]} ${base[2]}`;
  for (const [n, t] of dark) {
    const [r, g, b] = blend(base, black, t);
    palette[`--accent-${n}`] = `${r} ${g} ${b}`;
  }
  return palette;
}

export function applyAccentColor(hex: string): void {
  const palette = buildAccentPalette(hex);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(palette)) {
    root.style.setProperty(k, v);
  }
}
