import { OCCASIONS, SEASONS } from '../engine/contexts';
import type { Category, ContextKey, Formality, Warmth } from '../engine/types';

export const FORMALITY_SCALE: Record<Formality, string> = {
  1: 'beachwear', 2: 'casual', 3: 'smart', 4: 'tailored', 5: 'black tie',
};

export const WARMTH_SCALE: Record<Warmth, string> = {
  1: 'hot weather only', 2: 'light', 3: 'mid-weight', 4: 'warm', 5: 'deep winter',
};

export const CATEGORY_LABEL: Record<Category, string> = {
  top: 'Top', bottom: 'Bottom', full_body: 'Dress / jumpsuit',
  outerwear: 'Outerwear', shoes: 'Shoes', accessory: 'Accessory',
};

export function describeContext(key: ContextKey): string {
  const [occasionId, seasonId] = key.split('/');
  const occasion = OCCASIONS.find((o) => o.id === occasionId)?.label ?? occasionId;
  const season = SEASONS.find((s) => s.id === seasonId)?.label ?? seasonId;
  return `${occasion} · ${season}`;
}
