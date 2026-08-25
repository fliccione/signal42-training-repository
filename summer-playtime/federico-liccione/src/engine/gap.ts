/**
 * Gap analysis and the buy/don't-buy verdict — the reason this app exists.
 *
 * The core trick: the outfits a new garment adds are *exactly* the valid outfits
 * that contain it. So the marginal value of a hypothetical purchase is a
 * restricted enumeration, not a full recount. That makes scanning ~1900 candidate
 * archetypes cheap enough to run synchronously on every wardrobe edit.
 */

import { makeColor } from './color';
import { CONTEXT_KEYS } from './contexts';
import { analyseWardrobe, marginalOutfits } from './metrics';
import { byCategory } from './enumerate';
import type {
  Category, Color, ColorFamily, ContextKey, Formality, Item, Outfit, Warmth,
} from './types';

/** One representative hex per family. Coarse on purpose: R6 only reads the family and hue. */
export const FAMILY_SWATCHES: Readonly<Record<ColorFamily, string>> = {
  black: '#1a1a1a', white: '#f5f5f0', grey: '#8a8a8a', beige: '#d8c6a8',
  brown: '#6b4a2f', navy: '#1e2a44', denim: '#4a6b8a', blue: '#2f6fd0',
  green: '#2f8a4a', olive: '#6b7a3a', yellow: '#e0c020', orange: '#e07a20',
  red: '#c0302f', pink: '#d96f9a', purple: '#7a4ac0',
};

const CANDIDATE_CATEGORIES: readonly Category[] = ['top', 'bottom', 'full_body', 'outerwear', 'shoes'];
const FORMALITIES: readonly Formality[] = [1, 2, 3, 4, 5];
const WARMTHS: readonly Warmth[] = [1, 2, 3, 4, 5];

const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  top: 'top', bottom: 'trousers', full_body: 'dress', outerwear: 'jacket',
  shoes: 'shoes', accessory: 'accessory',
};

const FORMALITY_WORDS = ['', 'beach', 'casual', 'smart', 'tailored', 'black-tie'] as const;
const WARMTH_WORDS = ['', 'lightweight', 'light', 'mid-weight', 'warm', 'heavy'] as const;

export function describeArchetype(
  category: Category, family: ColorFamily, formality: Formality, warmth: Warmth,
): string {
  // Weight goes last, as an aside: "light black tailored top" reads as a shade of
  // black, which is not what the number means.
  return `${family} ${FORMALITY_WORDS[formality]} ${CATEGORY_LABELS[category]}, ${WARMTH_WORDS[warmth]}`;
}

/** A hypothetical garment. Solid-patterned only: a pattern can only ever reduce Δ under R5. */
export function makeCandidate(
  category: Category, family: ColorFamily, formality: Formality, warmth: Warmth,
  id = `cand:${category}:${family}:${formality}:${warmth}`,
): Item {
  const color: Color = makeColor(FAMILY_SWATCHES[family]);
  return {
    id,
    label: describeArchetype(category, family, formality, warmth),
    category,
    colors: [color],
    pattern: 'solid',
    formality,
    warmth,
    source: 'manual',
  };
}

export function candidateSpace(): Item[] {
  const out: Item[] = [];
  for (const category of CANDIDATE_CATEGORIES) {
    for (const family of Object.keys(FAMILY_SWATCHES) as ColorFamily[]) {
      for (const formality of FORMALITIES) {
        for (const warmth of WARMTHS) out.push(makeCandidate(category, family, formality, warmth));
      }
    }
  }
  return out;
}

/**
 * Priority weights over the 12 contexts. Defaults to uniform; the UI lets the
 * user raise the contexts they actually dress for.
 *
 * Without this, ranking by raw Δ degenerates into "buy more shoes": shoes and
 * outerwear are multiplicative slots, so they always win on count alone.
 * (SPEC.md §6.3, "Known bias".)
 */
export type ContextWeights = Partial<Record<ContextKey, number>>;

export const UNIFORM_WEIGHTS: ContextWeights = Object.fromEntries(
  CONTEXT_KEYS.map((k) => [k, 1]),
) as ContextWeights;

/** A context lifted from zero coverage counts for more than one merely widened. */
export const ZERO_COVERAGE_BONUS = 2;

/**
 * How many structural combinations a *new* garment of this category could join.
 *
 * This is the fix for the "buy more shoes" degeneracy. Shoes and outerwear sit in
 * multiplicative slots: a new pair of shoes joins every (top x bottom x layer)
 * combination the wardrobe already has, so it wins on raw count every time,
 * regardless of whether it adds anything you need. Dividing by the slot's
 * capacity asks the fair question instead:
 *
 *   "of all the outfits this garment *could* join, what fraction actually work?"
 *
 * A garment that fits 12 of its 20 possible outfits is a better buy than one that
 * fits 108 of its 300 — and only the normalised figure can see that.
 */
export function slotCapacity(wardrobe: readonly Item[], category: Category): number {
  const tops = byCategory(wardrobe, 'top').length;
  const bottoms = byCategory(wardrobe, 'bottom').length;
  const fullBodies = byCategory(wardrobe, 'full_body').length;
  const shoes = byCategory(wardrobe, 'shoes').length;
  const layers = byCategory(wardrobe, 'outerwear').length + 1; // +1 = worn without outerwear

  switch (category) {
    case 'top':       return bottoms * shoes * layers;
    case 'bottom':    return tops * shoes * layers;
    case 'full_body': return shoes * layers;
    case 'outerwear': return (tops * bottoms + fullBodies) * shoes;
    case 'shoes':     return (tops * bottoms + fullBodies) * layers;
    case 'accessory': return 0;
  }
}

export type Verdict = 'unlock' | 'useful' | 'redundant' | 'orphan';

export interface CandidateScore {
  candidate: Item;
  /** Distinct outfits unlocked, across all contexts. The number a user cares about. */
  delta: number;
  /** Structural combinations a garment in this slot could have joined. */
  capacity: number;
  /** delta / capacity — slot-fair, comparable across categories. */
  saturation: number;
  /** Saturation weighted by context priority, plus the zero-coverage bonus. Ranks. */
  score: number;
  deltaByContext: Record<ContextKey, number>;
  /** Contexts this garment lifts from zero. The findings that change behaviour. */
  fillsEmptyContexts: ContextKey[];
  /** A few concrete outfits, so the claim is inspectable rather than asserted. */
  sampleOutfits: Outfit[];
}

export interface CandidateVerdict extends CandidateScore {
  verdict: Verdict;
  /** Existing items this garment can actually be worn with. */
  pairsWith: Item[];
  /** Set when the verdict is `orphan`: why nothing works. */
  blockedReason: string | null;
}

const SAMPLE_LIMIT = 6;

function scoreCandidate(
  wardrobe: readonly Item[],
  candidate: Item,
  emptyContexts: readonly ContextKey[],
  weights: ContextWeights,
): CandidateScore {
  const { byContext, total } = marginalOutfits(wardrobe, candidate);

  const capacity = slotCapacity(wardrobe, candidate.category);
  const deltaByContext = Object.fromEntries(CONTEXT_KEYS.map((k) => [k, 0])) as Record<ContextKey, number>;
  let score = 0;
  const fillsEmptyContexts: ContextKey[] = [];

  for (const key of CONTEXT_KEYS) {
    const count = byContext.get(key)?.length ?? 0;
    deltaByContext[key] = count;
    if (count === 0) continue;
    // Normalised by slot capacity, so a top competes with a jacket on equal terms.
    score += (count / capacity) * (weights[key] ?? 0);
    if (emptyContexts.includes(key)) {
      fillsEmptyContexts.push(key);
      score += ZERO_COVERAGE_BONUS * (weights[key] ?? 0);
    }
  }

  const sampleOutfits: Outfit[] = [];
  const seen = new Set<string>();
  for (const outfits of byContext.values()) {
    for (const outfit of outfits) {
      if (sampleOutfits.length >= SAMPLE_LIMIT) break;
      if (seen.has(outfit.id)) continue;
      seen.add(outfit.id);
      sampleOutfits.push(outfit);
    }
  }

  return {
    candidate, delta: total, capacity,
    saturation: capacity === 0 ? 0 : total / capacity,
    score, deltaByContext, fillsEmptyContexts, sampleOutfits,
  };
}

export interface GapAnalysis {
  /** Best buys — at most one per category, so the list reads as distinct decisions. */
  recommendations: CandidateScore[];
  /**
   * The `unlock` bar, computed **per category**.
   *
   * A single global percentile cannot work: the candidate space is dominated by
   * shoes and outerwear, whose scores live on a different scale, so a genuinely
   * excellent pair of trousers would never clear a global bar. Each garment is
   * judged against its own slot.
   */
  unlockThresholdByCategory: Record<Category, number>;
  candidatesEvaluated: number;
}

const PER_CATEGORY_RECOMMENDATIONS = 1;

/**
 * Scan the candidate space and rank it on the slot-normalised score.
 *
 * Capped at `PER_CATEGORY_RECOMMENDATIONS` per category: ranking the raw list
 * returns five shades of the same pair of shoes, which is a worse answer than
 * one shoe, one top, one jacket.
 */
export function analyseGaps(
  wardrobe: readonly Item[],
  weights: ContextWeights = UNIFORM_WEIGHTS,
  limit = 5,
): GapAnalysis {
  const { emptyContexts } = analyseWardrobe(wardrobe);
  const scored = candidateSpace()
    .map((candidate) => scoreCandidate(wardrobe, candidate, emptyContexts, weights))
    .sort((a, b) => b.score - a.score || b.delta - a.delta);

  const recommendations: CandidateScore[] = [];
  const perCategory = new Map<Category, number>();
  for (const entry of scored) {
    if (entry.delta === 0) continue;
    const category = entry.candidate.category;
    const taken = perCategory.get(category) ?? 0;
    if (taken >= PER_CATEGORY_RECOMMENDATIONS) continue;
    perCategory.set(category, taken + 1);
    recommendations.push(entry);
    if (recommendations.length >= limit) break;
  }

  return {
    recommendations,
    unlockThresholdByCategory: thresholdsByCategory(scored),
    candidatesEvaluated: scored.length,
  };
}

/** 90th percentile of the positive scores within each category. */
function thresholdsByCategory(scored: readonly CandidateScore[]): Record<Category, number> {
  const buckets = new Map<Category, number[]>();
  for (const entry of scored) {
    if (entry.score <= 0) continue;
    const bucket = buckets.get(entry.candidate.category) ?? [];
    bucket.push(entry.score);
    buckets.set(entry.candidate.category, bucket);
  }
  const thresholds = {} as Record<Category, number>;
  for (const category of ['top', 'bottom', 'full_body', 'outerwear', 'shoes', 'accessory'] as Category[]) {
    const bucket = (buckets.get(category) ?? []).sort((a, b) => a - b);
    thresholds[category] = percentile(bucket, 0.9);
  }
  return thresholds;
}

export function percentile(sortedAscending: readonly number[], p: number): number {
  if (sortedAscending.length === 0) return 0;
  const index = Math.min(sortedAscending.length - 1, Math.floor(p * sortedAscending.length));
  return sortedAscending[index]!;
}

/**
 * "Should I buy this?" — the single question the product answers.
 *
 * `unlockThresholdByCategory` should come from a prior `analyseGaps` call on the
 * same wardrobe, so the verdict is calibrated. Omit it and any positive Δ is
 * merely `useful` — never `unlock`, since there is nothing to clear.
 */
export function judgeCandidate(
  wardrobe: readonly Item[],
  candidate: Item,
  options: { weights?: ContextWeights; unlockThresholdByCategory?: Record<Category, number> } = {},
): CandidateVerdict {
  const weights = options.weights ?? UNIFORM_WEIGHTS;
  const { emptyContexts } = analyseWardrobe(wardrobe);
  const scored = scoreCandidate(wardrobe, candidate, emptyContexts, weights);

  // Derived from the *full* enumeration, not the six sampled outfits: "pairs with
  // 11 things you own" is a claim the user will check against their wardrobe.
  const pairIds = new Set<string>();
  for (const outfits of marginalOutfits(wardrobe, candidate).byContext.values()) {
    for (const outfit of outfits) {
      for (const worn of [outfit.fullBody, outfit.top, outfit.bottom, outfit.outerwear, outfit.shoes]) {
        if (worn && worn.id !== candidate.id) pairIds.add(worn.id);
      }
    }
  }
  const pairsWith = wardrobe.filter((i) => pairIds.has(i.id));

  const bar = options.unlockThresholdByCategory?.[candidate.category];
  let verdict: Verdict;
  if (scored.delta === 0) verdict = 'orphan';
  else if (bar !== undefined && scored.score >= bar) verdict = 'unlock';
  else verdict = 'useful';

  // A garment can be valid on its own terms yet add nothing you don't already
  // have. We detect that by asking whether an identical-archetype item is
  // already in the wardrobe.
  if (verdict !== 'orphan' && hasEquivalent(wardrobe, candidate)) verdict = 'redundant';

  const blockedReason = scored.delta === 0
    ? explainOrphan(wardrobe, candidate)
    : null;

  return { ...scored, verdict, pairsWith, blockedReason };
}

function hasEquivalent(wardrobe: readonly Item[], candidate: Item): boolean {
  const family = candidate.colors[0]?.family;
  return wardrobe.some((item) =>
    item.id !== candidate.id &&
    item.category === candidate.category &&
    item.colors[0]?.family === family &&
    item.formality === candidate.formality &&
    item.warmth === candidate.warmth &&
    item.pattern === candidate.pattern);
}

/** Tally why every possible pairing failed, and report the modal rule. */
function explainOrphan(wardrobe: readonly Item[], candidate: Item): string {
  const { deadItems } = analyseWardrobe([...wardrobe, candidate]);
  const entry = deadItems.find((d) => d.item.id === candidate.id);
  if (entry?.blockedBy) {
    return `${entry.blockedBy.rule}: ${entry.blockedBy.reason}`;
  }
  return 'no valid outfit in any of the 12 contexts';
}
