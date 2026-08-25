import { describe, expect, it } from 'vitest';
import {
  CombinatorialLimitError, MAX_COMBINATIONS, combinationCount, enumerateStructural,
  indexWardrobe, outfitsContaining,
} from '../enumerate';
import { CONTEXT_KEYS } from '../contexts';
import { SEED_WARDROBE } from '../seed';
import { analyseWardrobe } from '../metrics';
import type { Item } from '../types';
import { BLACK, GREY, WHITE, item } from './fixtures';

const tiny: Item[] = [
  item('t1', 'top', WHITE, 3, 2),
  item('t2', 'top', GREY, 3, 2),
  item('b1', 'bottom', BLACK, 3, 2),
  item('b2', 'bottom', GREY, 3, 2),
  item('s1', 'shoes', BLACK, 3, 2),
  item('o1', 'outerwear', GREY, 3, 2),
];

describe('combinationCount', () => {
  it('is (tops*bottoms + fullBodies) * shoes * (outerwear + 1)', () => {
    // 2 tops * 2 bottoms = 4, no dresses, 1 pair of shoes, 1 jacket or none = 2
    expect(combinationCount(tiny)).toBe(8);
  });

  it('counts full-body garments as their own shape', () => {
    const withDress = [...tiny, item('f1', 'full_body', BLACK, 3, 2)];
    expect(combinationCount(withDress)).toBe((2 * 2 + 1) * 1 * 2);
  });

  it('is zero without shoes', () => {
    expect(combinationCount(tiny.filter((i) => i.category !== 'shoes'))).toBe(0);
  });

  it('ignores accessories', () => {
    const withBelt = [...tiny, item('a1', 'accessory', BLACK, 3, 1)];
    expect(combinationCount(withBelt)).toBe(combinationCount(tiny));
  });
});

describe('enumerateStructural', () => {
  it('yields exactly combinationCount outfits', () => {
    expect([...enumerateStructural(tiny)]).toHaveLength(combinationCount(tiny));
  });

  it('gives every outfit a distinct id', () => {
    const ids = [...enumerateStructural(tiny)].map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('restricted to one item, yields only outfits containing it', () => {
    const target = tiny[0]!; // t1
    const outfits = [...enumerateStructural(tiny, target)];
    expect(outfits).toHaveLength(2 * 1 * 2); // bottoms * shoes * outer-or-not
    expect(outfits.every((o) => o.top?.id === target.id)).toBe(true);
  });

  it('restricted to outerwear, never yields the bare-shouldered variants', () => {
    const jacket = tiny.find((i) => i.category === 'outerwear')!;
    const outfits = [...enumerateStructural(tiny, jacket)];
    expect(outfits).toHaveLength(2 * 2 * 1);
    expect(outfits.every((o) => o.outerwear?.id === 'o1')).toBe(true);
  });

  it('pinning a separate suppresses the full-body shape', () => {
    const withDress = [...tiny, item('f1', 'full_body', BLACK, 3, 2)];
    const outfits = [...enumerateStructural(withDress, tiny[0]!)];
    expect(outfits.every((o) => o.top?.id === 't1' && !o.fullBody)).toBe(true);
    expect(outfits).toHaveLength(2 * 1 * 2);
  });

  it('pinning a full-body garment suppresses the separates shape', () => {
    const dress = item('f1', 'full_body', BLACK, 3, 2);
    const outfits = [...enumerateStructural([...tiny, dress], dress)];
    expect(outfits.every((o) => o.fullBody?.id === 'f1' && !o.top && !o.bottom)).toBe(true);
    expect(outfits).toHaveLength(1 * 2); // shoes * outer-or-not
  });

  it('works for a garment not yet in the wardrobe', () => {
    const hypothetical = item('new', 'top', BLACK, 3, 2);
    const outfits = [...enumerateStructural(tiny, hypothetical)];
    expect(outfits).toHaveLength(2 * 1 * 2);
    expect(outfits.every((o) => o.top?.id === 'new')).toBe(true);
  });
});

describe('the combinatorial guard', () => {
  it('refuses a wardrobe past the limit instead of freezing', () => {
    // 60 tops * 60 bottoms * 40 shoes * 31 = 4.46M, well past the guard
    const huge: Item[] = [
      ...Array.from({ length: 60 }, (_, i) => item(`t${i}`, 'top', GREY, 3, 2)),
      ...Array.from({ length: 60 }, (_, i) => item(`b${i}`, 'bottom', GREY, 3, 2)),
      ...Array.from({ length: 40 }, (_, i) => item(`s${i}`, 'shoes', GREY, 3, 2)),
      ...Array.from({ length: 30 }, (_, i) => item(`o${i}`, 'outerwear', GREY, 3, 2)),
    ];
    expect(combinationCount(huge)).toBeGreaterThan(MAX_COMBINATIONS);
    expect(() => indexWardrobe(huge)).toThrow(CombinatorialLimitError);
  });
});

describe('indexWardrobe', () => {
  const index = indexWardrobe(tiny);

  it('keeps candidates as a superset of the valid outfits', () => {
    const candidateIds = new Set(index.candidates.map((o) => o.id));
    expect(index.valid.every((o) => candidateIds.has(o.id))).toBe(true);
  });

  it('deduplicates outfits valid in more than one context', () => {
    const perContext = CONTEXT_KEYS.reduce((sum, k) => sum + (index.byContext.get(k)?.length ?? 0), 0);
    expect(index.valid.length).toBeLessThanOrEqual(perContext);
    expect(new Set(index.valid.map((o) => o.id)).size).toBe(index.valid.length);
  });

  it('covers all twelve contexts', () => {
    expect([...index.byContext.keys()].sort()).toEqual([...CONTEXT_KEYS].sort());
  });
});

describe('the leave-one-out invariant', () => {
  /**
   * The engine's central shortcut: removing a garment removes exactly the outfits
   * that contain it, so "appearance count" and "leave-one-out delta" are the same
   * number. Gap analysis depends on this being exact, not approximate — so it is
   * checked against the slow path on the real seed wardrobe.
   */
  it('holds for every wearable garment in the seed wardrobe', () => {
    const baseline = analyseWardrobe(SEED_WARDROBE).totalOutfits;

    for (const target of SEED_WARDROBE.filter((i) => i.category !== 'accessory')) {
      const without = SEED_WARDROBE.filter((i) => i.id !== target.id);
      const recomputed = baseline - analyseWardrobe(without).totalOutfits;

      const containing = outfitsContaining(SEED_WARDROBE, target);
      const distinct = new Set<string>();
      for (const outfits of containing.values()) for (const o of outfits) distinct.add(o.id);

      expect(distinct.size, `${target.label} (${target.id})`).toBe(recomputed);
    }
  });
});
