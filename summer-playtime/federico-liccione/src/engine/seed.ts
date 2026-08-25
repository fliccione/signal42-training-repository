/**
 * The demo wardrobe.
 *
 * 24 garments, deliberately shaped like a real wardrobe rather than a balanced
 * test fixture: heavy on casual, thin on warm-and-formal, with a few genuinely
 * awkward pieces. The interesting findings are *emergent* — no context is
 * hand-tuned to be empty, and no garment is planted to be dead. The README
 * quotes whatever the engine actually reports for this set.
 *
 * No photographs: swatches are generated from these attributes (see ui/swatch.ts),
 * so nothing personal is ever committed.
 */

import { makeColor } from './color';
import type { Category, Formality, Item, Pattern, Warmth } from './types';

interface SeedSpec {
  id: string;
  label: string;
  category: Category;
  hex: string;
  pattern?: Pattern;
  formality: Formality;
  warmth: Warmth;
}

const SPECS: readonly SeedSpec[] = [
  // ── tops ───────────────────────────────────────────────────────────────────
  { id: 't1', label: 'white oxford shirt',        category: 'top', hex: '#f5f5f0', formality: 3, warmth: 2 },
  { id: 't2', label: 'light blue linen shirt',    category: 'top', hex: '#a8c8e0', formality: 2, warmth: 1 },
  { id: 't3', label: 'grey merino crewneck',      category: 'top', hex: '#8a8a8a', formality: 2, warmth: 3 },
  { id: 't4', label: 'navy cotton tee',           category: 'top', hex: '#1e2a44', formality: 1, warmth: 2 },
  { id: 't5', label: 'navy striped tee',          category: 'top', hex: '#f5f5f0', pattern: 'striped', formality: 1, warmth: 2 },
  { id: 't6', label: 'charcoal wool turtleneck',  category: 'top', hex: '#3a3a3a', formality: 3, warmth: 4 },
  { id: 't7', label: 'red graphic tee',           category: 'top', hex: '#c0302f', pattern: 'graphic', formality: 1, warmth: 2 },

  // ── bottoms ────────────────────────────────────────────────────────────────
  { id: 'b1', label: 'indigo jeans',              category: 'bottom', hex: '#3a4a6b', formality: 2, warmth: 3 },
  { id: 'b2', label: 'beige chinos',              category: 'bottom', hex: '#d8c6a8', formality: 3, warmth: 2 },
  { id: 'b3', label: 'black cotton shorts',       category: 'bottom', hex: '#1a1a1a', formality: 1, warmth: 1 },
  { id: 'b4', label: 'olive cargo trousers',      category: 'bottom', hex: '#6b7a3a', formality: 2, warmth: 3 },
  { id: 'b5', label: 'black slim trousers',       category: 'bottom', hex: '#232323', formality: 3, warmth: 2 },

  // ── full body ──────────────────────────────────────────────────────────────
  { id: 'f1', label: 'black knit dress',          category: 'full_body', hex: '#1c1c1c', formality: 3, warmth: 3 },
  { id: 'f2', label: 'floral summer dress',       category: 'full_body', hex: '#d96f9a', pattern: 'floral', formality: 2, warmth: 1 },

  // ── outerwear ──────────────────────────────────────────────────────────────
  { id: 'o1', label: 'denim jacket',              category: 'outerwear', hex: '#4a6b8a', formality: 2, warmth: 2 },
  { id: 'o2', label: 'navy quilted jacket',       category: 'outerwear', hex: '#22304d', formality: 2, warmth: 4 },
  { id: 'o3', label: 'camel wool coat',           category: 'outerwear', hex: '#c9a870', formality: 4, warmth: 5 },
  { id: 'o4', label: 'black leather jacket',      category: 'outerwear', hex: '#191919', formality: 2, warmth: 3 },

  // ── shoes ──────────────────────────────────────────────────────────────────
  { id: 's1', label: 'white leather sneakers',    category: 'shoes', hex: '#f0f0ea', formality: 2, warmth: 2 },
  { id: 's2', label: 'brown leather derbies',     category: 'shoes', hex: '#5a3a22', formality: 4, warmth: 3 },
  { id: 's3', label: 'black chelsea boots',       category: 'shoes', hex: '#1f1f1f', formality: 3, warmth: 4 },
  { id: 's4', label: 'tan suede loafers',         category: 'shoes', hex: '#b08050', formality: 3, warmth: 2 },
  { id: 's5', label: 'yellow running trainers',   category: 'shoes', hex: '#d8e020', formality: 1, warmth: 2 },

  // ── accessory (stored, excluded from enumeration in v1) ─────────────────────
  { id: 'a1', label: 'brown leather belt',        category: 'accessory', hex: '#6b4a2f', formality: 3, warmth: 1 },
];

export const SEED_WARDROBE: readonly Item[] = SPECS.map((spec) => ({
  id: spec.id,
  label: spec.label,
  category: spec.category,
  colors: [makeColor(spec.hex)],
  pattern: spec.pattern ?? 'solid',
  formality: spec.formality,
  warmth: spec.warmth,
  source: 'seed' as const,
}));
