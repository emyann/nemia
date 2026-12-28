/**
 * The contrast of two colours, as WCAG 2 defines it, and the reading of a colour the board's theme writes: what the board's tests and the
 * docs' hold their pairs of an ink and a ground with.
 */

/** A colour as sRGB: red, green and blue from 0 to 255. */
export type Rgb = readonly [number, number, number];

const linear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** A colour's relative luminance, as WCAG 2 defines it. */
const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/**
 * The contrast ratio of two colours, from 1 to 21, whichever is the lighter.
 * @param a One of the two colours.
 * @param b The other.
 */
export function ratio(a: Rgb, b: Rgb) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * A colour the theme writes as `hsl(<h> <s>% <l>%)`, in sRGB's channels; throws on any other notation.
 * @param hsl The colour as the theme's stylesheet writes it.
 */
export const rgbOf = (hsl: string) => {
  const parts = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)$/.exec(hsl.trim());
  if (!parts) throw new Error(`${hsl} is no hsl(h s% l%): regenerate the theme, npm run theme:generate in packages/ui`);
  const [h, s, l] = [Number(parts[1]), Number(parts[2]) / 100, Number(parts[3]) / 100];
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)] satisfies Rgb;
};
