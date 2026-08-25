import { describe, expect, it } from 'vitest';
import {
  FAMILY_SWATCHES, UNIFORM_WEIGHTS, analyseGaps, candidateSpace, judgeCandidate,
  makeCandidate, percentile, slotCapacity,
} from '../gap';
import { SEED_WARDROBE } from '../seed';
import { analyseWardrobe } from '../metrics';
import type { ContextWeights } from '../gap';
import type { Category, Item } from '../types';
import { BLACK, GREY, WHITE, item } from './fixtures';

describe('candidateSpace', () => {
  it('is 5 wearable slots x 15 families x 5 formalities x 5 warmths', () => {
    expect(candidateSpace()).toHaveLength(5 * Object.keys(FAMILY_SWATCHES).length * 5 * 5);
  });

  it('contains only solid garments — a pattern can only ever reduce delta under R5', () => {
    expect(candidateSpace().every((c) => c.pattern === 'solid')).toBe(true);
  });

  it('never proposes an accessory', () => {
    expect(candidateSpace().some((c) => c.category === 'accessory')).toBe(false);
  });

  it('describes archetypes in words a shopper could act on', () => {
    // weight goes last, as an aside: "warm grey ..." reads as a shade of grey
    expect(makeCandidate('bottom', 'grey', 4, 4).label).toBe('grey tailored trousers, warm');
    expect(makeCandidate('shoes', 'black', 2, 1).label).toBe('black casual shoes, lightweight');
  });
});

describe('slotCapacity', () => {
  // 2 tops, 2 bottoms, 1 dress, 1 pair of shoes, 1 jacket (=> 2 layer options)
  const wardrobe: Item[] = [
    item('t1', 'top', WHITE, 3, 2), item('t2', 'top', GREY, 3, 2),
    item('b1', 'bottom', BLACK, 3, 2), item('b2', 'bottom', GREY, 3, 2),
    item('f1', 'full_body', BLACK, 3, 2),
    item('s1', 'shoes', BLACK, 3, 2),
    item('o1', 'outerwear', GREY, 3, 2),
  ];

  it('counts the combinations a new garment of each slot could join', () => {
    expect(slotCapacity(wardrobe, 'top')).toBe(2 * 1 * 2);            // bottoms * shoes * layers
    expect(slotCapacity(wardrobe, 'bottom')).toBe(2 * 1 * 2);         // tops * shoes * layers
    expect(slotCapacity(wardrobe, 'full_body')).toBe(1 * 2);          // shoes * layers
    expect(slotCapacity(wardrobe, 'outerwear')).toBe((2 * 2 + 1) * 1);
    expect(slotCapacity(wardrobe, 'shoes')).toBe((2 * 2 + 1) * 2);
    expect(slotCapacity(wardrobe, 'accessory')).toBe(0);
  });

  it('shows why raw delta favours shoes: their slot is the largest', () => {
    expect(slotCapacity(wardrobe, 'shoes')).toBeGreaterThan(slotCapacity(wardrobe, 'top'));
  });
});

describe('percentile', () => {
  it('is the value at the index, not an interpolation', () => {
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9)).toBe(10);
    expect(percentile([1, 2, 3, 4, 5], 0)).toBe(1);
  });
  it('is zero on an empty set', () => {
    expect(percentile([], 0.9)).toBe(0);
  });
});

describe('analyseGaps on the seed wardrobe', () => {
  const gaps = analyseGaps(SEED_WARDROBE);

  it('evaluates the whole candidate space', () => {
    expect(gaps.candidatesEvaluated).toBe(candidateSpace().length);
  });

  it('returns at most one recommendation per slot', () => {
    const categories = gaps.recommendations.map((r) => r.candidate.category);
    expect(new Set(categories).size).toBe(categories.length);
  });

  it('does not collapse into "buy more shoes"', () => {
    // The regression this guards: before slot normalisation the top five were five
    // shades of the same pair of shoes, all with the identical highest raw delta.
    const shoes = gaps.recommendations.filter((r) => r.candidate.category === 'shoes');
    expect(shoes.length).toBeLessThanOrEqual(1);
  });

  it('ranks a garment that fills an empty context above a higher-delta one that does not', () => {
    const filler = gaps.recommendations.find((r) => r.fillsEmptyContexts.length > 0);
    const widener = gaps.recommendations.find((r) => r.fillsEmptyContexts.length === 0);
    expect(filler).toBeDefined();
    if (filler && widener) {
      expect(filler.score).toBeGreaterThan(widener.score);
      // and it does so *despite* a smaller raw delta — the whole point
      expect(filler.delta).toBeLessThan(widener.delta);
    }
  });

  it('never recommends a garment that adds nothing', () => {
    expect(gaps.recommendations.every((r) => r.delta > 0)).toBe(true);
  });

  it('calibrates the unlock bar per category, not globally', () => {
    const bars = gaps.unlockThresholdByCategory;
    const wearable: Category[] = ['top', 'bottom', 'full_body', 'outerwear', 'shoes'];
    for (const category of wearable) expect(bars[category]).toBeGreaterThan(0);
    expect(bars.accessory).toBe(0);
    // the bars genuinely differ, which is why a single global bar cannot work
    expect(new Set(wearable.map((c) => bars[c])).size).toBeGreaterThan(1);
  });

  it('is sorted best-first', () => {
    const scores = gaps.recommendations.map((r) => r.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });
});

describe('judgeCandidate', () => {
  const gaps = analyseGaps(SEED_WARDROBE);
  const judge = (candidate: Item) =>
    judgeCandidate(SEED_WARDROBE, candidate, { unlockThresholdByCategory: gaps.unlockThresholdByCategory });

  it('calls a duplicate of something you own redundant, however large its delta', () => {
    // the seed wardrobe already has white leather sneakers at formality 2, warmth 2
    const verdict = judge(makeCandidate('shoes', 'white', 2, 2));
    expect(verdict.delta).toBeGreaterThan(100);   // the biggest number in the app
    expect(verdict.verdict).toBe('redundant');    // and the wrong answer
  });

  it('calls a garment nothing can be worn with an orphan, and says which rule blocked it', () => {
    const verdict = judge(makeCandidate('outerwear', 'yellow', 5, 1));
    expect(verdict.delta).toBe(0);
    expect(verdict.verdict).toBe('orphan');
    expect(verdict.blockedReason).toMatch(/^R\d:/);
    expect(verdict.pairsWith).toHaveLength(0);
  });

  it('calls a genuine addition useful or better', () => {
    const verdict = judge(makeCandidate('bottom', 'grey', 4, 4));
    expect(verdict.delta).toBeGreaterThan(0);
    expect(['useful', 'unlock']).toContain(verdict.verdict);
    expect(verdict.pairsWith.length).toBeGreaterThan(0);
  });

  it('derives pairsWith from the full enumeration, not the sampled outfits', () => {
    const verdict = judge(makeCandidate('shoes', 'black', 2, 2));
    const idsInSamples = new Set(
      verdict.sampleOutfits.flatMap((o) =>
        [o.top, o.bottom, o.fullBody, o.outerwear].filter(Boolean).map((i) => i!.id)),
    );
    // six sampled outfits cannot possibly name every compatible garment
    expect(verdict.pairsWith.length).toBeGreaterThan(idsInSamples.size);
  });

  it('reports a delta consistent with a full recount', () => {
    const candidate = makeCandidate('top', 'green', 2, 2);
    const before = analyseWardrobe(SEED_WARDROBE).totalOutfits;
    const after = analyseWardrobe([...SEED_WARDROBE, candidate]).totalOutfits;
    expect(judge(candidate).delta).toBe(after - before);
  });

  it('cannot reach unlock without a calibrated bar', () => {
    const verdict = judgeCandidate(SEED_WARDROBE, makeCandidate('full_body', 'black', 3, 1));
    expect(verdict.verdict).not.toBe('unlock');
  });
});

describe('context weights', () => {
  it('change the ranking when the user only dresses for one occasion', () => {
    const summerOnly: ContextWeights = { 'casual/summer': 1 };
    const uniform = analyseGaps(SEED_WARDROBE, UNIFORM_WEIGHTS);
    const weighted = analyseGaps(SEED_WARDROBE, summerOnly);

    // every recommendation must now actually serve the one context asked for
    expect(weighted.recommendations.every((r) => r.deltaByContext['casual/summer'] > 0)).toBe(true);
    expect(weighted.recommendations.map((r) => r.candidate.id))
      .not.toEqual(uniform.recommendations.map((r) => r.candidate.id));
  });

  it('treat an unweighted context as worth nothing', () => {
    const gaps = analyseGaps(SEED_WARDROBE, { 'formal/winter': 1 });
    for (const r of gaps.recommendations) expect(r.deltaByContext['formal/winter']).toBeGreaterThan(0);
  });
});
