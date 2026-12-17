/** The colors of a workbook: the ones its theme names, the ones of the old palette by index, and the tint a color is made lighter or darker by. */

/** The palette the files made by old programs name colors by, from index 0. */
const INDEXED = [
  '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080', '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF',
  '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF', '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
  '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696', '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333',
];

/** The name of a color in the theme, in the order the cells number them: the light and the dark are swapped from the order the theme file lists them in. */
const THEME_ORDER = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];

/** The colors of the theme of a workbook, from its XML, by the number the cells name them by. */
export function themeColors(xml: string): string[] {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  const scheme = document.getElementsByTagNameNS('*', 'clrScheme')[0];
  if (!scheme) throw new Error('The theme of the workbook has no color scheme.');
  return THEME_ORDER.map((name) => {
    const color = scheme.getElementsByTagNameNS('*', name)[0]?.firstElementChild;
    const value = color?.getAttribute('lastClr') ?? color?.getAttribute('val');
    if (!value || !/^[0-9a-fA-F]{6}$/.test(value)) throw new Error(`The theme of the workbook has no color "${name}".`);
    return value.toUpperCase();
  });
}

const channels = (hex: string): [number, number, number] => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];

/** A color made lighter (tint above 0) or darker (below 0), as the spreadsheet program does: by the lightness of the color. */
function tinted(hex: string, tint: number): string {
  const [r, g, b] = channels(hex).map((value) => value / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
  const channel = (offset: number): number => {
    if (s === 0) return l;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    let t = h + offset;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(1 / 3), channel(0), channel(-1 / 3)].map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** The color a cell asks for, as CSS: by its ARGB (the alpha is not used by the spreadsheet program), by the theme with its tint, or by the old palette. */
export function cssColor(color: { argb?: string; theme?: number; tint?: number; indexed?: number } | undefined, theme: string[]): string | null {
  if (!color) return null;
  if (color.argb) return `#${color.argb.slice(-6)}`;
  if (color.theme !== undefined) {
    const base = theme[color.theme];
    if (!base) throw new Error(`The workbook asks for the color ${color.theme} of its theme, which has ${theme.length}.`);
    return `#${color.tint ? tinted(base, color.tint) : base}`;
  }
  if (color.indexed !== undefined) {
    // 64 is the color of the system for the text, which is black.
    const hex = color.indexed === 64 ? '000000' : INDEXED[color.indexed];
    if (!hex) throw new Error(`The workbook asks for the color ${color.indexed} of the palette, which does not have it.`);
    return `#${hex}`;
  }
  return null;
}
