import { describe, expect, it } from 'vitest';
import {
  RULE_CONFIG, checkColorHarmony, checkFormalitySpread, checkOccasion, checkPatternClash,
  checkStructure, checkWarmth, meanFormality, outfitWarmth, validate,
} from '../rules';
import { OCCASIONS, SEASONS } from '../contexts';
import type { Context, Outfit } from '../types';
import { BLACK, CYAN, GREY, RED, WHITE, YELLOW_GREEN, item } from './fixtures';

const occasion = (id: string) => OCCASIONS.find((o) => o.id === id)!;
const season = (id: string) => SEASONS.find((s) => s.id === id)!;
const ctx = (o: string, s: string): Context => ({ occasion: occasion(o), season: season(s) });

const outfit = (parts: Partial<Outfit> & Pick<Outfit, 'shoes'>): Outfit => ({ id: 'test', ...parts });

describe('R1 structure', () => {
  const top = item('top', 'top', WHITE, 3, 2);
  const bottom = item('bottom', 'bottom', BLACK, 3, 2);
  const dress = item('dress', 'full_body', BLACK, 3, 2);
  const shoes = item('shoes', 'shoes', BLACK, 3, 2);

  it('accepts top + bottom + shoes', () => {
    expect(checkStructure(outfit({ top, bottom, shoes })).ok).toBe(true);
  });

  it('accepts full body + shoes', () => {
    expect(checkStructure(outfit({ fullBody: dress, shoes })).ok).toBe(true);
  });

  it('rejects a full body worn with separates', () => {
    const result = checkStructure(outfit({ fullBody: dress, top, shoes }));
    expect(result).toMatchObject({ ok: false, rule: 'R1' });
  });

  it('rejects a missing bottom', () => {
    expect(checkStructure(outfit({ top, shoes })).ok).toBe(false);
  });

  it('rejects an item in the wrong slot', () => {
    const result = checkStructure(outfit({ top: bottom, bottom, shoes }));
    expect(result).toMatchObject({ ok: false, rule: 'R1' });
  });
});

describe('R2 formality spread', () => {
  const shoes = item('shoes', 'shoes', BLACK, 3, 2);
  // spread is measured across worn items, so the boundary is exactly maxFormalitySpread
  it(`accepts a spread of exactly ${RULE_CONFIG.maxFormalitySpread}`, () => {
    const o = outfit({ top: item('t', 'top', WHITE, 4, 2), bottom: item('b', 'bottom', BLACK, 3, 2), shoes });
    expect(checkFormalitySpread(o).ok).toBe(true);
  });

  it('rejects a spread one step wider', () => {
    const o = outfit({ top: item('t', 'top', WHITE, 5, 2), bottom: item('b', 'bottom', BLACK, 3, 2), shoes });
    expect(checkFormalitySpread(o)).toMatchObject({ ok: false, rule: 'R2' });
  });

  it('includes outerwear in the spread', () => {
    const o = outfit({
      top: item('t', 'top', WHITE, 3, 2), bottom: item('b', 'bottom', BLACK, 3, 2), shoes,
      outerwear: item('o', 'outerwear', GREY, 1, 2),
    });
    expect(checkFormalitySpread(o)).toMatchObject({ ok: false, rule: 'R2' });
  });
});

describe('R3 occasion fit', () => {
  // mean of 3,3,4 = 3.33 -> rounds to 3
  const o = outfit({
    top: item('t', 'top', WHITE, 3, 2), bottom: item('b', 'bottom', BLACK, 3, 2),
    shoes: item('s', 'shoes', BLACK, 4, 2),
  });

  it('computes the mean over worn items', () => {
    expect(meanFormality(o)).toBeCloseTo(10 / 3, 5);
  });

  it('accepts work (3-4)', () => {
    expect(checkOccasion(o, ctx('work', 'mid')).ok).toBe(true);
  });

  it('accepts smart casual (2-3) at the same rounded level', () => {
    expect(checkOccasion(o, ctx('smart_casual', 'mid')).ok).toBe(true);
  });

  it('rejects casual (1-2)', () => {
    expect(checkOccasion(o, ctx('casual', 'mid'))).toMatchObject({ ok: false, rule: 'R3' });
  });

  it('rejects formal (4-5)', () => {
    expect(checkOccasion(o, ctx('formal', 'mid'))).toMatchObject({ ok: false, rule: 'R3' });
  });
});

describe('R4 warmth band', () => {
  // weights: top .30, bottom .25, shoes .10  -> total .65
  // warmth 1 everywhere => 1.0
  const light = outfit({
    top: item('t', 'top', WHITE, 2, 1), bottom: item('b', 'bottom', BLACK, 2, 1),
    shoes: item('s', 'shoes', BLACK, 2, 1),
  });

  it('is a slot-weighted mean, normalised over present slots', () => {
    expect(outfitWarmth(light)).toBeCloseTo(1, 5);

    // top 4, bottom 2, shoes 3 => (.30*4 + .25*2 + .10*3) / .65 = 2.0 / .65
    const mixed = outfit({
      top: item('t', 'top', WHITE, 2, 4), bottom: item('b', 'bottom', BLACK, 2, 2),
      shoes: item('s', 'shoes', BLACK, 2, 3),
    });
    expect(outfitWarmth(mixed)).toBeCloseTo(2.0 / 0.65, 5);
  });

  it('lets outerwear pull the mean up', () => {
    const withCoat = outfit({
      ...light, outerwear: item('o', 'outerwear', GREY, 2, 5),
    });
    // (.30*1 + .25*1 + .10*1 + .35*5) / 1.00 = 2.4
    expect(outfitWarmth(withCoat)).toBeCloseTo(2.4, 5);
  });

  it('accepts summer for a warmth-1 outfit and rejects winter', () => {
    expect(checkWarmth(light, ctx('casual', 'summer')).ok).toBe(true);
    expect(checkWarmth(light, ctx('casual', 'winter'))).toMatchObject({ ok: false, rule: 'R4' });
  });

  it('reports the direction of the mismatch', () => {
    const result = checkWarmth(light, ctx('casual', 'winter'));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('too light');
  });
});

describe('R5 pattern clash', () => {
  const shoes = item('s', 'shoes', BLACK, 2, 2);
  it('tolerates exactly one patterned item', () => {
    const o = outfit({
      top: item('t', 'top', WHITE, 2, 2, 'striped'), bottom: item('b', 'bottom', BLACK, 2, 2), shoes,
    });
    expect(checkPatternClash(o).ok).toBe(true);
  });

  it('rejects two', () => {
    const o = outfit({
      top: item('t', 'top', WHITE, 2, 2, 'striped'),
      bottom: item('b', 'bottom', BLACK, 2, 2, 'checked'), shoes,
    });
    expect(checkPatternClash(o)).toMatchObject({ ok: false, rule: 'R5' });
  });
});

describe('R6 colour harmony', () => {
  const shoes = item('s', 'shoes', BLACK, 2, 2); // neutral

  it('accepts an all-neutral outfit', () => {
    const o = outfit({
      top: item('t', 'top', WHITE, 2, 2), bottom: item('b', 'bottom', GREY, 2, 2), shoes,
    });
    expect(checkColorHarmony(o).ok).toBe(true);
  });

  it('accepts one saturated colour against neutrals', () => {
    const o = outfit({ top: item('t', 'top', RED, 2, 2), bottom: item('b', 'bottom', GREY, 2, 2), shoes });
    expect(checkColorHarmony(o).ok).toBe(true);
  });

  it('rejects a mid-range clash', () => {
    const o = outfit({
      top: item('t', 'top', RED, 2, 2), bottom: item('b', 'bottom', YELLOW_GREEN, 2, 2), shoes,
    });
    const result = checkColorHarmony(o);
    expect(result).toMatchObject({ ok: false, rule: 'R6' });
    if (!result.ok) expect(result.reason).toMatch(/clashes with/);
  });

  it('accepts complementary hues', () => {
    const o = outfit({ top: item('t', 'top', RED, 2, 2), bottom: item('b', 'bottom', CYAN, 2, 2), shoes });
    expect(checkColorHarmony(o).ok).toBe(true);
  });

  it('rejects four non-neutral colours even when each pair harmonises', () => {
    // all four are the same family, so every pair passes; only the count rule fires
    const o = outfit({
      top: item('t', 'top', '#ff0000', 2, 2),
      bottom: item('b', 'bottom', '#e00000', 2, 2),
      outerwear: item('o', 'outerwear', '#d00000', 2, 2),
      shoes: item('s', 'shoes', '#c00000', 2, 2),
    });
    expect(checkColorHarmony(o)).toMatchObject({ ok: false, rule: 'R6' });
  });
});

describe('validate', () => {
  it('returns the cheapest failing rule first', () => {
    // structurally broken AND colour-clashing: R1 must win
    const o = outfit({
      top: item('t', 'top', RED, 1, 1), shoes: item('s', 'shoes', YELLOW_GREEN, 5, 5),
    });
    expect(validate(o, ctx('casual', 'summer'))).toMatchObject({ ok: false, rule: 'R1' });
  });

  it('accepts a coherent outfit', () => {
    const o = outfit({
      top: item('t', 'top', WHITE, 3, 2), bottom: item('b', 'bottom', GREY, 3, 2),
      shoes: item('s', 'shoes', BLACK, 3, 2),
    });
    expect(validate(o, ctx('work', 'summer')).ok).toBe(true);
  });
});
