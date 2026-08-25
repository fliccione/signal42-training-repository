import { makeColor } from '../color';
import type { Category, Formality, Item, Pattern, Warmth } from '../types';

/** Terse item builder so a test reads as the scenario it describes. */
export function item(
  id: string,
  category: Category,
  hex: string,
  formality: Formality,
  warmth: Warmth,
  pattern: Pattern = 'solid',
): Item {
  return { id, label: id, category, colors: [makeColor(hex)], pattern, formality, warmth, source: 'manual' };
}

export const BLACK = '#1a1a1a';
export const WHITE = '#f5f5f0';
export const GREY = '#8a8a8a';
export const RED = '#ff0000';
export const YELLOW_GREEN = '#80ff00';
export const CYAN = '#00ffff';
