/**
 * Validity rules R1–R6.
 *
 * Each rule is a pure predicate that returns a machine-readable failure reason.
 * The reason is what the UI shows next to a dead garment ("blocked by R6:
 * red and green clash"), so it is part of the product, not a debug string.
 *
 * Every threshold lives in RULE_CONFIG. No rule may contain a bare numeric
 * literal — that constraint is what keeps the model tunable and reviewable.
 */

import { HARMONY, colorsHarmonise } from './color';
import type { Context, Item, Outfit, RuleId, RuleResult } from './types';

export const RULE_CONFIG = {
  /** R2: max allowed spread between the most and least formal worn item. */
  maxFormalitySpread: 1,
  /** R5: how many non-solid items an outfit tolerates. */
  maxPatternedItems: 1,
  /** R4: slot weights for the warmth mean, normalised over present slots. */
  warmthWeights: {
    full_body: 0.45,
    top: 0.3,
    bottom: 0.25,
    outerwear: 0.35,
    shoes: 0.1,
  },
} as const;

const ok: RuleResult = { ok: true };
const fail = (rule: RuleId, reason: string): RuleResult => ({ ok: false, rule, reason });

/** The items actually worn, in a stable order. Excludes empty slots. */
export function wornItems(outfit: Outfit): Item[] {
  const worn: Item[] = [];
  if (outfit.fullBody) worn.push(outfit.fullBody);
  if (outfit.top) worn.push(outfit.top);
  if (outfit.bottom) worn.push(outfit.bottom);
  if (outfit.outerwear) worn.push(outfit.outerwear);
  worn.push(outfit.shoes);
  return worn;
}

/** R1 — structure: either top+bottom+shoes or full_body+shoes. */
export function checkStructure(outfit: Outfit): RuleResult {
  const hasSeparates = Boolean(outfit.top && outfit.bottom);
  const hasFullBody = Boolean(outfit.fullBody);

  if (hasFullBody && (outfit.top || outfit.bottom)) {
    return fail('R1', 'a full-body garment cannot be worn with a separate top or bottom');
  }
  if (!hasFullBody && !hasSeparates) {
    return fail('R1', 'incomplete: needs either a top and a bottom, or a full-body garment');
  }
  if (!outfit.shoes) return fail('R1', 'incomplete: no shoes');

  for (const [slot, expected] of [
    ['top', 'top'], ['bottom', 'bottom'], ['fullBody', 'full_body'],
    ['outerwear', 'outerwear'], ['shoes', 'shoes'],
  ] as const) {
    const item = outfit[slot];
    if (item && item.category !== expected) {
      return fail('R1', `${item.label} is a ${item.category}, it cannot fill the ${expected} slot`);
    }
  }
  return ok;
}

/** R2 — formality spread across worn items. */
export function checkFormalitySpread(outfit: Outfit): RuleResult {
  const levels = wornItems(outfit).map((i) => i.formality);
  const spread = Math.max(...levels) - Math.min(...levels);
  if (spread > RULE_CONFIG.maxFormalitySpread) {
    return fail('R2', `formality spread of ${spread} is too wide (max ${RULE_CONFIG.maxFormalitySpread})`);
  }
  return ok;
}

export function meanFormality(outfit: Outfit): number {
  const levels = wornItems(outfit).map((i) => i.formality);
  return levels.reduce((a, b) => a + b, 0) / levels.length;
}

/** R3 — the outfit's formality lands inside the occasion's range. */
export function checkOccasion(outfit: Outfit, context: Context): RuleResult {
  const level = Math.round(meanFormality(outfit));
  const [lo, hi] = context.occasion.formalityRange;
  if (level < lo || level > hi) {
    return fail('R3', `formality ${level} is outside ${context.occasion.label} (${lo}–${hi})`);
  }
  return ok;
}

/** Slot-weighted mean warmth, normalised over the slots actually filled. */
export function outfitWarmth(outfit: Outfit): number {
  const w = RULE_CONFIG.warmthWeights;
  const contributions: Array<[number, number]> = [];
  if (outfit.fullBody) contributions.push([w.full_body, outfit.fullBody.warmth]);
  if (outfit.top) contributions.push([w.top, outfit.top.warmth]);
  if (outfit.bottom) contributions.push([w.bottom, outfit.bottom.warmth]);
  if (outfit.outerwear) contributions.push([w.outerwear, outfit.outerwear.warmth]);
  contributions.push([w.shoes, outfit.shoes.warmth]);

  const totalWeight = contributions.reduce((sum, [weight]) => sum + weight, 0);
  const weighted = contributions.reduce((sum, [weight, warmth]) => sum + weight * warmth, 0);
  return weighted / totalWeight;
}

/** R4 — the outfit's warmth sits inside the season's band. */
export function checkWarmth(outfit: Outfit, context: Context): RuleResult {
  const warmth = outfitWarmth(outfit);
  const { targetWarmth, tolerance, label } = context.season;
  if (Math.abs(warmth - targetWarmth) > tolerance) {
    const direction = warmth > targetWarmth ? 'too warm' : 'too light';
    return fail('R4', `${direction} for ${label}: warmth ${warmth.toFixed(2)} vs target ${targetWarmth} ±${tolerance}`);
  }
  return ok;
}

/** R5 — at most one non-solid item. */
export function checkPatternClash(outfit: Outfit): RuleResult {
  const patterned = wornItems(outfit).filter((i) => i.pattern !== 'solid');
  if (patterned.length > RULE_CONFIG.maxPatternedItems) {
    return fail('R5', `${patterned.length} patterned items clash (${patterned.map((i) => i.pattern).join(' + ')})`);
  }
  return ok;
}

/** R6 — colour harmony over dominant colours. */
export function checkColorHarmony(outfit: Outfit): RuleResult {
  const worn = wornItems(outfit);
  const dominant = worn
    .map((item) => ({ item, color: item.colors[0] }))
    .filter((entry): entry is { item: Item; color: NonNullable<typeof entry.color> } => Boolean(entry.color));

  const nonNeutral = dominant.filter((d) => !d.color.isNeutral);
  if (nonNeutral.length > HARMONY.maxNonNeutralColors) {
    return fail('R6', `${nonNeutral.length} non-neutral colours is too busy (max ${HARMONY.maxNonNeutralColors})`);
  }

  for (let i = 0; i < nonNeutral.length; i++) {
    for (let j = i + 1; j < nonNeutral.length; j++) {
      const a = nonNeutral[i]!;
      const b = nonNeutral[j]!;
      if (!colorsHarmonise(a.color, b.color)) {
        return fail('R6', `${a.color.family} (${a.item.label}) clashes with ${b.color.family} (${b.item.label})`);
      }
    }
  }
  return ok;
}

/** Rules that hold regardless of context — cheap, so they run first. */
export const CONTEXT_FREE_RULES = [
  checkStructure,
  checkFormalitySpread,
  checkPatternClash,
  checkColorHarmony,
] as const;

/** Rules that depend on occasion/season. */
export const CONTEXTUAL_RULES = [checkOccasion, checkWarmth] as const;

/**
 * Full validation. Returns the *first* failure: the rules are ordered cheapest
 * first, and a garment blocked by structure has nothing to say about colour.
 */
export function validate(outfit: Outfit, context: Context): RuleResult {
  for (const rule of CONTEXT_FREE_RULES) {
    const result = rule(outfit);
    if (!result.ok) return result;
  }
  for (const rule of CONTEXTUAL_RULES) {
    const result = rule(outfit, context);
    if (!result.ok) return result;
  }
  return ok;
}

/** Context-free prefilter: if this fails, the outfit is invalid in all 12 contexts. */
export function validateContextFree(outfit: Outfit): RuleResult {
  for (const rule of CONTEXT_FREE_RULES) {
    const result = rule(outfit);
    if (!result.ok) return result;
  }
  return ok;
}

/**
 * Only the contextual rules. Call this after `validateContextFree` has passed to
 * avoid re-running the cheap rules once per context — gap analysis scans ~1900
 * candidates across 12 contexts, so the duplicated work is the hot path.
 */
export function validateContextual(outfit: Outfit, context: Context): RuleResult {
  for (const rule of CONTEXTUAL_RULES) {
    const result = rule(outfit, context);
    if (!result.ok) return result;
  }
  return ok;
}
