import { describe, expect, it } from 'vitest';
import { chromaOf, classifyFamily, colorsHarmonise, hexToHsl, hueDistance, isNeutralFamily, makeColor } from '../color';

describe('hexToHsl', () => {
  it('handles achromatic values', () => {
    expect(hexToHsl('#000000')).toEqual({ h: 0, s: 0, l: 0 });
    expect(hexToHsl('#ffffff')).toEqual({ h: 0, s: 0, l: 1 });
    expect(hexToHsl('#808080').s).toBe(0);
  });

  it('expands three-digit hex', () => {
    expect(hexToHsl('#f00')).toEqual(hexToHsl('#ff0000'));
  });

  it('puts primaries on the right hues', () => {
    expect(hexToHsl('#ff0000').h).toBe(0);
    expect(hexToHsl('#00ff00').h).toBe(120);
    expect(hexToHsl('#0000ff').h).toBe(240);
  });

  it('rejects malformed input rather than guessing', () => {
    expect(() => hexToHsl('nope')).toThrow(/invalid hex/);
    expect(() => hexToHsl('#12345')).toThrow(/invalid hex/);
  });
});

describe('classifyFamily', () => {
  const cases: Array<[string, string]> = [
    ['#1a1a1a', 'black'],
    ['#f5f5f0', 'white'],
    ['#8a8a8a', 'grey'],
    ['#d8c6a8', 'beige'],   // desaturated light warm tone, not orange
    ['#6b4a2f', 'brown'],   // same hue band, darker
    ['#1e2a44', 'navy'],    // dark desaturated blue
    ['#4a6b8a', 'denim'],   // mid blue, moderate saturation
    ['#6b7a3a', 'olive'],   // desaturated yellow-green
    ['#c0302f', 'red'],
    ['#2f8a4a', 'green'],
    ['#7a4ac0', 'purple'],
    ['#232323', 'black'],   // near-black, above the raw l<=0.12 line
    ['#3a3a3a', 'grey'],    // charcoal reads grey, not black
    ['#f0f0ea', 'white'],
    ['#a8c8e0', 'blue'],    // light blue is a colour, not a neutral
    ['#c9a870', 'beige'],   // camel: sits at s=0.452, just over the old 0.45 cut
    ['#5a3a22', 'brown'],   // tan leather: same saturation, darker
    ['#e07a20', 'orange'],  // a genuinely orange garment must stay orange
  ];
  it.each(cases)('classifies %s as %s', (hex, family) => {
    expect(classifyFamily(hex)).toBe(family);
  });

  it('treats the earth and greyscale families as neutral, saturated hues as not', () => {
    for (const family of ['black', 'white', 'grey', 'beige', 'brown', 'navy', 'denim'] as const) {
      expect(isNeutralFamily(family)).toBe(true);
    }
    for (const family of ['red', 'green', 'yellow', 'pink', 'purple', 'olive', 'blue'] as const) {
      expect(isNeutralFamily(family)).toBe(false);
    }
  });
});

describe('the near-white trap', () => {
  // Regression: HSL saturation is unstable at extreme lightness. #f5f5f0 reports
  // s ~= 0.2 with a hue of 60 degrees, which a saturation-based classifier reads
  // as olive. Chroma is the stable signal.
  it('reports a misleadingly high saturation for off-white', () => {
    const { s, h } = hexToHsl('#f5f5f0');
    expect(s).toBeGreaterThan(0.15);
    expect(h).toBe(60);
  });

  it('but a chroma that is unambiguously achromatic', () => {
    expect(chromaOf('#f5f5f0')).toBeLessThan(0.08);
  });

  it('so it classifies as white and counts as a neutral', () => {
    expect(classifyFamily('#f5f5f0')).toBe('white');
    expect(makeColor('#f5f5f0').isNeutral).toBe(true);
  });
});

describe('the earth-tone trap', () => {
  // Regression: the warm band's saturation cut was 0.45, and camel (#c9a870) and
  // tan leather (#5a3a22) both sit at 0.452. They classified as `orange`, which is
  // not a neutral, so R6 then subjected a camel coat and a pair of brown brogues to
  // clash checks against every colour in the wardrobe.
  it('treats camel and tan leather as neutrals', () => {
    for (const hex of ['#c9a870', '#5a3a22', '#b08050', '#d8c6a8']) {
      expect(makeColor(hex).isNeutral, hex).toBe(true);
    }
  });

  it('without swallowing saturated oranges', () => {
    for (const hex of ['#e07a20', '#ff8000']) {
      expect(makeColor(hex).isNeutral, hex).toBe(false);
    }
  });
});

describe('hueDistance', () => {
  it('measures the short way round the wheel', () => {
    expect(hueDistance(10, 350)).toBe(20);
    expect(hueDistance(0, 180)).toBe(180);
    expect(hueDistance(0, 181)).toBe(179);
  });
  it('normalises out-of-range input', () => {
    expect(hueDistance(370, 10)).toBe(0);
    expect(hueDistance(-10, 350)).toBe(0);
  });
});

describe('colorsHarmonise', () => {
  const red = makeColor('#ff0000');       // h 0
  const orange = makeColor('#ff8000');    // h 30  -> analogous boundary
  const yellowGreen = makeColor('#80ff00'); // h 90 -> clash with red
  const cyan = makeColor('#00ffff');      // h 180 -> complementary to red
  const black = makeColor('#000000');

  it('lets neutrals pair with anything', () => {
    expect(colorsHarmonise(black, yellowGreen)).toBe(true);
    expect(colorsHarmonise(yellowGreen, black)).toBe(true);
  });

  it('accepts analogous hues up to and including 30 degrees', () => {
    expect(hueDistance(red.hsl.h, orange.hsl.h)).toBe(30);
    expect(colorsHarmonise(red, orange)).toBe(true);
  });

  it('rejects the mid-range clash', () => {
    expect(colorsHarmonise(red, yellowGreen)).toBe(false);
  });

  it('accepts complementary hues', () => {
    expect(colorsHarmonise(red, cyan)).toBe(true);
  });

  it('is symmetric', () => {
    for (const [a, b] of [[red, orange], [red, yellowGreen], [red, cyan]] as const) {
      expect(colorsHarmonise(a, b)).toBe(colorsHarmonise(b, a));
    }
  });
});
