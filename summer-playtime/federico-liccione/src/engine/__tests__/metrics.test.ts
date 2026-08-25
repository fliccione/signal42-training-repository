import { describe, expect, it } from 'vitest';
import { UNDERUSED_SHARE, analyseWardrobe, diagnoseDeadItem, isWearable, marginalOutfits } from '../metrics';
import { SEED_WARDROBE } from '../seed';
import type { Item } from '../types';
import { BLACK, GREY, WHITE, YELLOW_GREEN, item } from './fixtures';

/**
 * A wardrobe small enough to count by hand.
 *
 *   top   white  f3 w2      bottom  grey   f3 w2      shoes  black f3 w2
 *
 * One structural combination, all-neutral, no patterns, spread 0, mean formality
 * 3, warmth (.30*2 + .25*2 + .10*2)/.65 = 2.0.
 *   R3: level 3 -> smart_casual (2-3) and work (3-4) accept; casual/formal reject.
 *   R4: warmth 2.0 -> summer |2.0-1.5| = 0.5 <= 0.8 accepts
 *                     mid    |2.0-3.0| = 1.0 >  0.9 rejects
 *                     winter |2.0-4.3| = 2.3        rejects
 * So exactly two contexts accept it: smart_casual/summer and work/summer.
 */
const minimal: Item[] = [
  item('t', 'top', WHITE, 3, 2),
  item('b', 'bottom', GREY, 3, 2),
  item('s', 'shoes', BLACK, 3, 2),
];

describe('analyseWardrobe on a hand-computed wardrobe', () => {
  const report = analyseWardrobe(minimal);

  it('finds the single outfit', () => {
    expect(report.combinationsConsidered).toBe(1);
    expect(report.totalOutfits).toBe(1);
  });

  it('accepts it in exactly the two predicted contexts', () => {
    expect(report.coverage['smart_casual/summer']).toBe(1);
    expect(report.coverage['work/summer']).toBe(1);
    expect(report.coverage['casual/summer']).toBe(0);
    expect(report.coverage['formal/summer']).toBe(0);
    expect(report.coverage['work/mid']).toBe(0);
    expect(report.coverage['work/winter']).toBe(0);
  });

  it('lists the other ten contexts as empty', () => {
    expect(report.emptyContexts).toHaveLength(10);
    expect(report.emptyContexts).not.toContain('work/summer');
  });

  it('reports efficiency as outfits per wearable garment', () => {
    expect(report.efficiency).toBeCloseTo(1 / 3, 5);
  });

  it('credits each garment with the one outfit, deduplicated across contexts', () => {
    for (const usage of report.usage) {
      expect(usage.outfitCount, usage.item.label).toBe(1);
      // the same outfit is counted once per context it is valid in
      expect(usage.byContext['smart_casual/summer']).toBe(1);
      expect(usage.byContext['work/summer']).toBe(1);
    }
  });
});

describe('dead garments', () => {
  it('flags a garment that clashes with everything it could be worn with', () => {
    // yellow-green top against the only bottom (grey, neutral) is fine on colour,
    // so make the clash unavoidable: a saturated bottom the top cannot sit next to
    const clashing: Item[] = [
      item('t', 'top', YELLOW_GREEN, 3, 2),
      item('b', 'bottom', '#ff0000', 3, 2), // red, 90 degrees away -> R6
      item('s', 'shoes', BLACK, 3, 2),
    ];
    const report = analyseWardrobe(clashing);
    expect(report.totalOutfits).toBe(0);
    expect(report.deadItems).toHaveLength(3);
    expect(report.deadItems[0]!.blockedBy).toMatchObject({ rule: 'R6' });
  });

  it('attributes the modal blocking rule, not just a count', () => {
    const wardrobe: Item[] = [
      item('t', 'top', WHITE, 1, 2),
      item('b', 'bottom', GREY, 1, 2),
      item('s', 'shoes', BLACK, 1, 2),
      item('gown', 'full_body', BLACK, 5, 1), // formality 5 against shoes at 1
    ];
    const diagnosis = diagnoseDeadItem(wardrobe, wardrobe[3]!);
    expect(diagnosis).toMatchObject({ rule: 'R2' });
    expect(diagnosis!.share).toBeGreaterThan(0);
    expect(diagnosis!.share).toBeLessThanOrEqual(1);
  });

  it('returns no diagnosis when there was nothing to combine with', () => {
    expect(diagnoseDeadItem([], item('lonely', 'top', WHITE, 3, 2))).toBeNull();
  });

  it('never reports an accessory as dead — accessories are out of enumeration', () => {
    const report = analyseWardrobe([...minimal, item('belt', 'accessory', BLACK, 3, 1)]);
    expect(report.deadItems).toHaveLength(0);
    expect(report.usage.map((u) => u.item.id)).not.toContain('belt');
    expect(isWearable(item('belt', 'accessory', BLACK, 3, 1))).toBe(false);
  });
});

describe('the seed wardrobe', () => {
  const report = analyseWardrobe(SEED_WARDROBE);

  it('has no truly dead garment — the honest result for a coherent wardrobe', () => {
    expect(report.deadItems).toHaveLength(0);
  });

  it('surfaces dead capital as a long tail instead', () => {
    expect(report.underused.length).toBeGreaterThan(0);
    for (const u of report.underused) {
      expect(u.outfitCount).toBeGreaterThan(0);
      expect(u.outfitCount).toBeLessThan(report.totalOutfits * UNDERUSED_SHARE);
    }
    // reported worst-first, so the panel reads as a to-do list
    const counts = report.underused.map((u) => u.outfitCount);
    expect([...counts].sort((a, b) => a - b)).toEqual(counts);
  });

  it('leaves at least one context uncovered', () => {
    expect(report.emptyContexts.length).toBeGreaterThan(0);
  });

  it('ranks load-bearing garments highest-first', () => {
    const counts = report.loadBearing.map((u) => u.outfitCount);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
  });
});

describe('marginalOutfits', () => {
  it('is exactly the difference a full recount would show', () => {
    const candidate = item('new', 'top', BLACK, 3, 2);
    const before = analyseWardrobe(SEED_WARDROBE).totalOutfits;
    const after = analyseWardrobe([...SEED_WARDROBE, candidate]).totalOutfits;
    expect(marginalOutfits(SEED_WARDROBE, candidate).total).toBe(after - before);
  });

  it('is zero for a garment nothing can be worn with', () => {
    const orphan = item('orphan', 'top', YELLOW_GREEN, 5, 5);
    expect(marginalOutfits(minimal, orphan).total).toBe(0);
  });
});
