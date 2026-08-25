/**
 * Domain types for the combinatorial engine.
 *
 * Nothing in `src/engine` may import React, the network, or browser storage.
 * The engine is a pure function of its inputs — that is what makes every number
 * the UI shows falsifiable. `purity.test.ts` enforces it.
 */

export type Category = 'top' | 'bottom' | 'full_body' | 'outerwear' | 'shoes' | 'accessory';

export type Pattern = 'solid' | 'striped' | 'checked' | 'floral' | 'graphic' | 'other';

export type ColorFamily =
  | 'black' | 'white' | 'grey' | 'beige' | 'brown' | 'navy' | 'denim'
  | 'blue' | 'green' | 'olive' | 'yellow' | 'orange' | 'red' | 'pink' | 'purple';

/** 1 = beachwear … 5 = black tie */
export type Formality = 1 | 2 | 3 | 4 | 5;
/** 1 = hot weather only … 5 = deep winter */
export type Warmth = 1 | 2 | 3 | 4 | 5;

export interface Hsl {
  /** 0..359 */ h: number;
  /** 0..1 */ s: number;
  /** 0..1 */ l: number;
}

export interface Color {
  hex: string;
  family: ColorFamily;
  isNeutral: boolean;
  hsl: Hsl;
}

export type ItemSource = 'vision' | 'manual' | 'seed';

export interface Item {
  id: string;
  label: string;
  category: Category;
  /** 1..3 colours, most dominant first. Only the dominant one drives harmony. */
  colors: Color[];
  pattern: Pattern;
  formality: Formality;
  warmth: Warmth;
  source: ItemSource;
  /** 0..1, present only when `source === 'vision'`. */
  confidence?: number;
  /** IndexedDB key. Never serialised into the repo. */
  photoKey?: string;
}

/** The slots an outfit can fill. `accessory` is excluded from enumeration in v1. */
export interface Outfit {
  id: string;
  top?: Item;
  bottom?: Item;
  fullBody?: Item;
  outerwear?: Item;
  shoes: Item;
}

export type OccasionId = 'casual' | 'smart_casual' | 'work' | 'formal';
export type SeasonId = 'summer' | 'mid' | 'winter';

export interface Occasion {
  id: OccasionId;
  label: string;
  /** inclusive range on the rounded mean formality */
  formalityRange: [number, number];
}

export interface Season {
  id: SeasonId;
  label: string;
  /** slot-weighted mean warmth this season targets */
  targetWarmth: number;
  tolerance: number;
}

export interface Context {
  occasion: Occasion;
  season: Season;
}

export type ContextKey = `${OccasionId}/${SeasonId}`;

/** Machine-readable reason an outfit was rejected. Rendered in the UI verbatim. */
export type RuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';

export interface RuleFailure {
  rule: RuleId;
  reason: string;
}

export type RuleResult = { ok: true } | ({ ok: false } & RuleFailure);
