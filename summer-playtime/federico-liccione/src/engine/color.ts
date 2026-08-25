/**
 * Colour reasoning.
 *
 * The only claim this module makes is about *hue geometry* — same family,
 * analogous, or complementary. It has no opinion on taste. Neutrality is a
 * lookup, not a computation, because "navy is a neutral" is a convention we are
 * choosing to adopt (see SPEC.md §6.2), not something derivable from HSL.
 */

import type { Color, ColorFamily, Hsl } from './types';

const NEUTRAL_FAMILIES: ReadonlySet<ColorFamily> = new Set<ColorFamily>([
  'black', 'white', 'grey', 'beige', 'brown', 'navy', 'denim',
]);

export function isNeutralFamily(family: ColorFamily): boolean {
  return NEUTRAL_FAMILIES.has(family);
}

export function hexToHsl(hex: string): Hsl {
  const normalised = hex.trim().replace(/^#/, '');
  const full = normalised.length === 3
    ? normalised.split('').map((c) => c + c).join('')
    : normalised;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`invalid hex colour: ${hex}`);
  }
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) return { h: 0, s: 0, l };

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;

  return { h: h % 360, s, l };
}

/** Chroma: max−min over the RGB channels, 0..1. Free of HSL's degeneracy at the extremes. */
export function chromaOf(hex: string): number {
  const normalised = hex.trim().replace(/^#/, '');
  const full = normalised.length === 3 ? normalised.split('').map((c) => c + c).join('') : normalised;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error(`invalid hex colour: ${hex}`);
  const channels = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  return Math.max(...channels) - Math.min(...channels);
}

/**
 * Thresholds for family classification. Named because each one encodes a
 * judgement about how a colour *reads* on a garment, not a fact about HSL.
 */
export const CLASSIFY = {
  /** Below this chroma a colour reads as greyscale regardless of its hue. */
  achromaticChroma: 0.08,
  blackMaxLightness: 0.16,
  whiteMinLightness: 0.8,
  /**
   * Upper saturation bound for the warm band (hue 20-50) to read as beige/brown
   * rather than orange.
   *
   * This was 0.45, which misclassified the two most common wardrobe colours there
   * are: camel (#c9a870) and tan leather (#5a3a22) both sit at s=0.452 and came out
   * as `orange`. Since orange is not a neutral, R6 then subjected a camel coat and
   * a pair of brown brogues to clash checks against every colour in the wardrobe,
   * which is wrong and measurably suppressed their outfit counts. Found by looking
   * at the rendered wardrobe, not by a test. (See REVIEW.md.)
   */
  warmBandMaxSaturation: 0.62,
} as const;

/**
 * Classify a hex into one of our families. Deliberately coarse: the engine only
 * needs the family for neutrality and the same-family harmony shortcut.
 *
 * The greyscale decision keys on **chroma** (max−min), not HSL saturation. At
 * extreme lightness the saturation denominator collapses, so an off-white like
 * `#f5f5f0` reports s≈0.2 with a hue of 60° and would otherwise classify as
 * olive. Chroma has no such degeneracy. (Found by a test, see REVIEW.md.)
 */
export function classifyFamily(hex: string): ColorFamily {
  const { h, s, l } = hexToHsl(hex);
  const chroma = chromaOf(hex);

  if (chroma <= CLASSIFY.achromaticChroma) {
    if (l <= CLASSIFY.blackMaxLightness) return 'black';
    if (l >= CLASSIFY.whiteMinLightness) return 'white';
    return 'grey';
  }

  // Warm mid/light tones read as beige/brown rather than orange: camel, tan,
  // chocolate, sand. This band covers most leather and most chinos ever made.
  if (h >= 20 && h < 50 && s <= CLASSIFY.warmBandMaxSaturation) return l >= 0.6 ? 'beige' : 'brown';
  // Dark, desaturated blues read as navy.
  if (h >= 200 && h < 260 && l <= 0.32) return 'navy';
  // Mid blues at moderate saturation read as denim.
  if (h >= 200 && h < 240 && s <= 0.5 && l <= 0.6) return 'denim';
  // Desaturated yellow-greens read as olive.
  if (h >= 60 && h < 100 && s <= 0.5) return 'olive';

  if (h < 15 || h >= 345) return 'red';
  if (h < 40) return 'orange';
  if (h < 70) return 'yellow';
  if (h < 165) return 'green';
  if (h < 200) return 'blue';
  if (h < 260) return 'blue';
  if (h < 290) return 'purple';
  return 'pink';
}

export function makeColor(hex: string): Color {
  const family = classifyFamily(hex);
  return { hex: hex.startsWith('#') ? hex : `#${hex}`, family, isNeutral: isNeutralFamily(family), hsl: hexToHsl(hex) };
}

/** Shortest distance between two hues on the 360° wheel: 0..180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(((a % 360) + 360) % 360 - (((b % 360) + 360) % 360));
  return Math.min(d, 360 - d);
}

export const HARMONY = {
  analogousMaxDelta: 30,
  complementaryRange: [150, 210] as [number, number],
  maxNonNeutralColors: 3,
} as const;

/**
 * Two non-neutral colours are compatible when they are the same family,
 * analogous, or complementary. Everything in between is a clash.
 */
export function colorsHarmonise(a: Color, b: Color): boolean {
  if (a.isNeutral || b.isNeutral) return true;
  if (a.family === b.family) return true;
  const d = hueDistance(a.hsl.h, b.hsl.h);
  if (d <= HARMONY.analogousMaxDelta) return true;
  const [lo, hi] = HARMONY.complementaryRange;
  return d >= lo && d <= hi;
}
