/**
 * Outfit enumeration.
 *
 * Strategy: build every structurally legal combination once, discard those that
 * fail the context-free rules (R1, R2, R5, R6), then bucket the survivors by
 * context using only R3 and R4. A candidate rejected on colour is rejected in
 * all 12 contexts, so paying for that check twelve times is waste.
 */

import { CONTEXTS, keyOf } from './contexts';
import { validateContextFree, validateContextual } from './rules';
import type { Category, Context, ContextKey, Item, Outfit } from './types';

/**
 * Hard guard from SPEC.md §6.3. A wardrobe large enough to exceed this is out of
 * scope for v1; we surface it rather than freezing the tab.
 */
export const MAX_COMBINATIONS = 250_000;

export class CombinatorialLimitError extends Error {
  constructor(readonly attempted: number) {
    super(`wardrobe too large: ${attempted} combinations exceeds the ${MAX_COMBINATIONS} guard`);
    this.name = 'CombinatorialLimitError';
  }
}

export function byCategory(items: readonly Item[], category: Category): Item[] {
  return items.filter((i) => i.category === category);
}

/** How many structural combinations a wardrobe implies, before any rule runs. */
export function combinationCount(items: readonly Item[]): number {
  const tops = byCategory(items, 'top').length;
  const bottoms = byCategory(items, 'bottom').length;
  const fullBodies = byCategory(items, 'full_body').length;
  const shoes = byCategory(items, 'shoes').length;
  const outerLayers = byCategory(items, 'outerwear').length + 1; // +1 = no outerwear
  return (tops * bottoms + fullBodies) * shoes * outerLayers;
}

function outfitId(outfit: Omit<Outfit, 'id'>): string {
  return [outfit.fullBody?.id, outfit.top?.id, outfit.bottom?.id, outfit.outerwear?.id, outfit.shoes.id]
    .filter(Boolean)
    .join('+');
}

/**
 * Every structurally legal outfit, optionally restricted to those containing
 * `mustInclude`. The restriction is what makes gap analysis cheap: the outfits a
 * new garment adds are exactly the valid outfits that contain it.
 */
export function* enumerateStructural(
  items: readonly Item[],
  mustInclude?: Item,
): Generator<Outfit> {
  const pick = (category: Category): Item[] => {
    if (mustInclude && mustInclude.category === category) return [mustInclude];
    return byCategory(items, category);
  };

  const tops = pick('top');
  const bottoms = pick('bottom');
  const fullBodies = pick('full_body');
  const shoes = pick('shoes');
  // `undefined` models the no-outerwear case explicitly rather than by a flag.
  const outerLayers: Array<Item | undefined> =
    mustInclude?.category === 'outerwear' ? [mustInclude] : [undefined, ...byCategory(items, 'outerwear')];

  // The two shapes are mutually exclusive, so pinning a garment to one of them
  // must suppress the other. Without this, asking for "outfits containing this
  // dress" also yields every top+bottom combination — which silently inflates
  // every marginal-value figure in the product. (Caught by the leave-one-out
  // invariant test; see REVIEW.md.)
  const skipSeparates = mustInclude?.category === 'full_body';
  const skipFullBody = mustInclude?.category === 'top' || mustInclude?.category === 'bottom';

  for (const shoe of shoes) {
    for (const outerwear of outerLayers) {
      if (!skipSeparates) {
        for (const top of tops) {
          for (const bottom of bottoms) {
            const base = { top, bottom, shoes: shoe, ...(outerwear ? { outerwear } : {}) };
            yield { id: outfitId(base), ...base };
          }
        }
      }
      if (!skipFullBody) {
        for (const fullBody of fullBodies) {
          const base = { fullBody, shoes: shoe, ...(outerwear ? { outerwear } : {}) };
          yield { id: outfitId(base), ...base };
        }
      }
    }
  }
}

export interface WardrobeIndex {
  /** Outfits that pass the context-free rules. Shared by all 12 contexts. */
  readonly candidates: readonly Outfit[];
  /** Valid outfits per context. */
  readonly byContext: ReadonlyMap<ContextKey, readonly Outfit[]>;
  /** All outfits valid in at least one context, deduplicated. */
  readonly valid: readonly Outfit[];
  /** Structural combinations considered. */
  readonly combinationsConsidered: number;
}

/**
 * The single expensive pass. Everything the UI shows is derived from this.
 */
export function indexWardrobe(items: readonly Item[]): WardrobeIndex {
  const total = combinationCount(items);
  if (total > MAX_COMBINATIONS) throw new CombinatorialLimitError(total);

  const candidates: Outfit[] = [];
  for (const outfit of enumerateStructural(items)) {
    if (validateContextFree(outfit).ok) candidates.push(outfit);
  }

  const byContext = new Map<ContextKey, readonly Outfit[]>();
  const validIds = new Set<string>();
  const valid: Outfit[] = [];

  for (const context of CONTEXTS) {
    const accepted = candidates.filter((outfit) => validateContextual(outfit, context).ok);
    byContext.set(keyOf(context), accepted);
    for (const outfit of accepted) {
      if (!validIds.has(outfit.id)) {
        validIds.add(outfit.id);
        valid.push(outfit);
      }
    }
  }

  return { candidates, byContext, valid, combinationsConsidered: total };
}

/**
 * Valid outfits containing `item`, per context.
 *
 * Used for two things that turn out to be the same computation:
 *  - the marginal value of adding a garment (Δ outfits), and
 *  - the cost of removing one (leave-one-out), since deleting an item removes
 *    exactly the outfits that contain it.
 */
export function outfitsContaining(
  items: readonly Item[],
  item: Item,
  contexts: readonly Context[] = CONTEXTS,
): Map<ContextKey, Outfit[]> {
  const result = new Map<ContextKey, Outfit[]>();
  for (const context of contexts) result.set(keyOf(context), []);

  for (const outfit of enumerateStructural(items, item)) {
    if (!validateContextFree(outfit).ok) continue;
    for (const context of contexts) {
      if (validateContextual(outfit, context).ok) result.get(keyOf(context))!.push(outfit);
    }
  }
  return result;
}

export function countAcross(byContext: ReadonlyMap<ContextKey, readonly Outfit[]>): number {
  const seen = new Set<string>();
  for (const outfits of byContext.values()) for (const o of outfits) seen.add(o.id);
  return seen.size;
}
