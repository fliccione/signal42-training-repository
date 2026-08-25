/**
 * Wardrobe metrics.
 *
 * Every number here is derived from `indexWardrobe`, so every claim the UI makes
 * traces back to an enumerated list of outfits the user can open and inspect.
 */

import { CONTEXTS, CONTEXT_KEYS, keyOf } from './contexts';
import { enumerateStructural, indexWardrobe, outfitsContaining } from './enumerate';
import { validate, validateContextFree } from './rules';
import type { Context, ContextKey, Item, Outfit, RuleId } from './types';

/** Categories that participate in outfit enumeration. `accessory` does not (v1). */
export const WEARABLE_CATEGORIES = ['top', 'bottom', 'full_body', 'outerwear', 'shoes'] as const;

export function isWearable(item: Item): boolean {
  return (WEARABLE_CATEGORIES as readonly string[]).includes(item.category);
}

export interface ItemUsage {
  item: Item;
  /** Valid outfits this item appears in, deduplicated across contexts. */
  outfitCount: number;
  /** Per-context appearance counts. */
  byContext: Record<ContextKey, number>;
}

export interface DeadItem {
  item: Item;
  /** The rule that blocked it most often, with an example reason. */
  blockedBy: { rule: RuleId; reason: string; share: number } | null;
}

export interface WardrobeReport {
  itemCount: number;
  wearableCount: number;
  /** Valid outfits in at least one context. The headline number. */
  totalOutfits: number;
  coverage: Record<ContextKey, number>;
  /** Contexts with zero coverage — the holes worth filling. */
  emptyContexts: ContextKey[];
  efficiency: number;
  usage: ItemUsage[];
  /** Highest-usage items first. Usually the cheap neutrals. */
  loadBearing: ItemUsage[];
  deadItems: DeadItem[];
  /**
   * Garments that are valid but barely used — below `UNDERUSED_SHARE` of the
   * wardrobe's total outfits.
   *
   * The seed wardrobe has *zero* truly dead garments, which is the honest result
   * for a coherent wardrobe: a garment that pairs with nothing is rarer than the
   * pitch suggests. Dead capital shows up as a long tail instead, so that is what
   * the product reports. (SPEC.md §6.3 asked only for the zero case; see REVIEW.md.)
   */
  underused: ItemUsage[];
  combinationsConsidered: number;
}

/** A garment appearing in less than this share of all valid outfits is dead capital. */
export const UNDERUSED_SHARE = 0.05;

function emptyCoverage(): Record<ContextKey, number> {
  return Object.fromEntries(CONTEXT_KEYS.map((k) => [k, 0])) as Record<ContextKey, number>;
}

/**
 * Why a garment never makes it into an outfit.
 *
 * We enumerate the outfits it *could* have been in and tally which rule rejected
 * them. The modal rule is the actionable answer ("nothing you own is formal
 * enough to sit next to it"), which is more useful than "0 outfits".
 */
export function diagnoseDeadItem(items: readonly Item[], item: Item): DeadItem['blockedBy'] {
  const tally = new Map<RuleId, { count: number; reason: string }>();
  let considered = 0;

  for (const outfit of enumerateStructural(items, item)) {
    considered++;
    const contextFree = validateContextFree(outfit);
    if (!contextFree.ok) {
      const entry = tally.get(contextFree.rule) ?? { count: 0, reason: contextFree.reason };
      tally.set(contextFree.rule, { count: entry.count + 1, reason: entry.reason });
      continue;
    }
    // Passed the context-free rules but no context accepted it: attribute the
    // failure to the first contextual rule that rejected it everywhere.
    for (const context of CONTEXTS) {
      const result = validate(outfit, context);
      if (!result.ok) {
        const entry = tally.get(result.rule) ?? { count: 0, reason: result.reason };
        tally.set(result.rule, { count: entry.count + 1, reason: entry.reason });
      }
    }
  }

  if (considered === 0 || tally.size === 0) return null;

  let best: { rule: RuleId; reason: string; count: number } | null = null;
  for (const [rule, { count, reason }] of tally) {
    if (!best || count > best.count) best = { rule, reason, count };
  }
  if (!best) return null;
  const totalFailures = [...tally.values()].reduce((sum, e) => sum + e.count, 0);
  return { rule: best.rule, reason: best.reason, share: best.count / totalFailures };
}

export function analyseWardrobe(items: readonly Item[]): WardrobeReport {
  const index = indexWardrobe(items);
  const wearable = items.filter(isWearable);

  const coverage = emptyCoverage();
  for (const key of CONTEXT_KEYS) coverage[key] = index.byContext.get(key)?.length ?? 0;

  // One pass over the valid outfits gives both usage and dead items: removing an
  // item removes exactly the outfits containing it, so "leave-one-out delta" and
  // "appearance count" are the same quantity. (See REVIEW.md — the spec asked for
  // re-enumeration; this is the exact equivalent, not an approximation.)
  const usageById = new Map<string, ItemUsage>();
  for (const item of wearable) {
    usageById.set(item.id, { item, outfitCount: 0, byContext: emptyCoverage() });
  }
  const seenPerItem = new Map<string, Set<string>>();

  for (const context of CONTEXTS) {
    const key = keyOf(context);
    for (const outfit of index.byContext.get(key) ?? []) {
      for (const worn of [outfit.fullBody, outfit.top, outfit.bottom, outfit.outerwear, outfit.shoes]) {
        if (!worn) continue;
        const usage = usageById.get(worn.id);
        if (!usage) continue;
        usage.byContext[key] += 1;
        let seen = seenPerItem.get(worn.id);
        if (!seen) { seen = new Set(); seenPerItem.set(worn.id, seen); }
        if (!seen.has(outfit.id)) { seen.add(outfit.id); usage.outfitCount += 1; }
      }
    }
  }

  const usage = [...usageById.values()];
  const deadItems = usage
    .filter((u) => u.outfitCount === 0)
    .map<DeadItem>((u) => ({ item: u.item, blockedBy: diagnoseDeadItem(items, u.item) }));

  const underusedCutoff = index.valid.length * UNDERUSED_SHARE;

  return {
    itemCount: items.length,
    wearableCount: wearable.length,
    totalOutfits: index.valid.length,
    coverage,
    emptyContexts: CONTEXT_KEYS.filter((k) => coverage[k] === 0),
    efficiency: wearable.length === 0 ? 0 : index.valid.length / wearable.length,
    usage,
    loadBearing: [...usage].sort((a, b) => b.outfitCount - a.outfitCount),
    deadItems,
    underused: usage
      .filter((u) => u.outfitCount > 0 && u.outfitCount < underusedCutoff)
      .sort((a, b) => a.outfitCount - b.outfitCount),
    combinationsConsidered: index.combinationsConsidered,
  };
}

/** Outfits a hypothetical garment would unlock, by context. Exact, not sampled. */
export function marginalOutfits(
  wardrobe: readonly Item[],
  candidate: Item,
  contexts: readonly Context[] = CONTEXTS,
): { byContext: Map<ContextKey, Outfit[]>; total: number } {
  const byContext = outfitsContaining(wardrobe, candidate, contexts);
  const seen = new Set<string>();
  for (const outfits of byContext.values()) for (const o of outfits) seen.add(o.id);
  return { byContext, total: seen.size };
}
