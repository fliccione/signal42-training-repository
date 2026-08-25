/**
 * The 12 contexts an outfit is judged against.
 *
 * These numbers are conventions, not truths (SPEC.md §6.2). They live here so a
 * reviewer can disagree with a specific threshold instead of the whole idea.
 */

import type { Context, ContextKey, Occasion, OccasionId, Season, SeasonId } from './types';

export const OCCASIONS: readonly Occasion[] = [
  { id: 'casual',       label: 'Casual',       formalityRange: [1, 2] },
  { id: 'smart_casual', label: 'Smart casual', formalityRange: [2, 3] },
  { id: 'work',         label: 'Work',         formalityRange: [3, 4] },
  { id: 'formal',       label: 'Formal',       formalityRange: [4, 5] },
];

export const SEASONS: readonly Season[] = [
  { id: 'summer', label: 'Summer', targetWarmth: 1.5, tolerance: 0.8 },
  { id: 'mid',    label: 'Spring / Autumn', targetWarmth: 3.0, tolerance: 0.9 },
  { id: 'winter', label: 'Winter', targetWarmth: 4.3, tolerance: 0.9 },
];

export const CONTEXTS: readonly Context[] = OCCASIONS.flatMap((occasion) =>
  SEASONS.map((season) => ({ occasion, season })),
);

export function contextKey(occasion: OccasionId, season: SeasonId): ContextKey {
  return `${occasion}/${season}`;
}

export function keyOf(context: Context): ContextKey {
  return contextKey(context.occasion.id, context.season.id);
}

export const CONTEXT_KEYS: readonly ContextKey[] = CONTEXTS.map(keyOf);
