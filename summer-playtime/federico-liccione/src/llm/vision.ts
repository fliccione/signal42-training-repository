/**
 * Photo -> garment attributes.
 *
 * This is the one job in the product a language model is genuinely better at than
 * code: looking at a flat-lay photo and saying "mid-weight charcoal wool, tailored".
 * It is also the only place a model's output enters the system, so it is fenced:
 *
 *  - a forced, `strict` tool call, so the shape is guaranteed by the API rather than
 *    by parsing prose;
 *  - every field validated again on arrival, because a guaranteed shape is not a
 *    guaranteed *value* (nothing stops a model returning formality 9);
 *  - per-field confidence surfaced to the user, and every value editable;
 *  - the engine consumes the *confirmed* draft, never this output directly.
 */

import type Anthropic from '@anthropic-ai/sdk';
import { makeColor } from '../engine/color';
import type { Category, Formality, Item, Pattern, Warmth } from '../engine/types';
import { MODEL, accountFor } from './client';
import type { CallUsage } from './client';

const CATEGORIES: Category[] = ['top', 'bottom', 'full_body', 'outerwear', 'shoes', 'accessory'];
const PATTERNS: Pattern[] = ['solid', 'striped', 'checked', 'floral', 'graphic', 'other'];

const TOOL_NAME = 'record_garment';

const GARMENT_TOOL: Anthropic.Tool = {
  name: TOOL_NAME,
  description:
    'Record the observable attributes of the single garment in the photograph. '
    + 'Describe only what is visible; do not infer a brand, price, or owner.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      label: {
        type: 'string',
        description: 'A short natural name, e.g. "charcoal wool trousers". Lowercase, no brand.',
      },
      category: { type: 'string', enum: CATEGORIES, description: 'Which slot the garment fills.' },
      dominant_hex: {
        type: 'string',
        description: 'Dominant colour as a 6-digit hex code, e.g. "#3f3f45".',
      },
      pattern: { type: 'string', enum: PATTERNS },
      formality: {
        type: 'integer',
        description: '1 beachwear, 2 casual, 3 smart, 4 tailored, 5 black tie.',
      },
      warmth: {
        type: 'integer',
        description: '1 hot weather only, 2 light, 3 mid-weight, 4 warm, 5 deep winter.',
      },
      confidence: {
        type: 'number',
        description: 'Your confidence in these attributes overall, 0 to 1.',
      },
    },
    required: ['label', 'category', 'dominant_hex', 'pattern', 'formality', 'warmth', 'confidence'],
  },
};

const SYSTEM = [
  'You catalogue garments from flat-lay photographs for a wardrobe tool.',
  'Report only what is observable in the image.',
  'If the photo shows more than one garment, describe the largest one.',
  'If you cannot tell a value, choose the middle of the scale and lower your confidence.',
].join(' ');

export interface VisionDraft {
  item: Item;
  /** Kept so the UI can show what was inferred and let the user correct it. */
  raw: GarmentAttributes;
  usage: CallUsage;
  /** Non-fatal problems: a value the model returned that had to be clamped. */
  warnings: string[];
}

export interface GarmentAttributes {
  label: string;
  category: Category;
  dominant_hex: string;
  pattern: Pattern;
  formality: number;
  warmth: number;
  confidence: number;
}

function clampLevel(value: unknown, field: string, warnings: string[]): 1 | 2 | 3 | 4 | 5 {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1 || n > 5) {
    warnings.push(`${field} came back as ${JSON.stringify(value)}; clamped into 1-5.`);
  }
  const clamped = Math.min(5, Math.max(1, Number.isFinite(n) ? n : 3));
  return clamped as 1 | 2 | 3 | 4 | 5;
}

function safeHex(value: unknown, warnings: string[]): string {
  if (typeof value === 'string' && /^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(value.trim())) {
    return value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`;
  }
  warnings.push(`dominant_hex came back as ${JSON.stringify(value)}; fell back to mid grey.`);
  return '#8a8a8a';
}

/**
 * A guaranteed schema is not a guaranteed value. Everything the model sends is
 * re-checked here, and anything out of range is clamped with a visible warning
 * rather than silently accepted or thrown away.
 */
export function toItem(raw: GarmentAttributes, id: string): { item: Item; warnings: string[] } {
  const warnings: string[] = [];
  const category = CATEGORIES.includes(raw.category) ? raw.category : 'top';
  if (category !== raw.category) warnings.push(`unknown category ${JSON.stringify(raw.category)}; used "top".`);
  const pattern = PATTERNS.includes(raw.pattern) ? raw.pattern : 'solid';
  if (pattern !== raw.pattern) warnings.push(`unknown pattern ${JSON.stringify(raw.pattern)}; used "solid".`);

  const confidence = Number.isFinite(raw.confidence)
    ? Math.min(1, Math.max(0, raw.confidence))
    : 0;

  const item: Item = {
    id,
    label: String(raw.label ?? 'unnamed garment').slice(0, 60),
    category,
    colors: [makeColor(safeHex(raw.dominant_hex, warnings))],
    pattern,
    formality: clampLevel(raw.formality, 'formality', warnings) as Formality,
    warmth: clampLevel(raw.warmth, 'warmth', warnings) as Warmth,
    source: 'vision',
    confidence,
  };
  return { item, warnings };
}

export interface ImagePayload {
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  base64: string;
}

/**
 * One photo, one garment. Effort is `low` because this is perception, not reasoning —
 * and thinking is left at its adaptive default rather than disabled, since disabling
 * it on this model can put a tool call into the visible text instead of a tool block.
 */
export async function readGarment(
  client: Anthropic,
  image: ImagePayload,
  id: string,
  now: () => number = () => Date.now(),
): Promise<VisionDraft> {
  const startedAt = now();

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    system: SYSTEM,
    output_config: { effort: 'low' },
    tools: [GARMENT_TOOL],
    tool_choice: { type: 'tool', name: TOOL_NAME },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } },
        { type: 'text', text: 'Catalogue this garment.' },
      ],
    }],
  });

  const block = response.content.find((b) => b.type === 'tool_use' && b.name === TOOL_NAME);
  if (!block || block.type !== 'tool_use') {
    throw new Error('The model did not return garment attributes. Try a clearer, single-garment photo.');
  }

  const raw = block.input as GarmentAttributes;
  const { item, warnings } = toItem(raw, id);
  return { item, raw, usage: accountFor(response.usage, startedAt, now()), warnings };
}

/** Reads a File into the base64 payload the API wants. Rejects anything not an image. */
export function readImageFile(file: File): Promise<ImagePayload> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
  const mediaType = allowed.find((t) => t === file.type);
  if (!mediaType) {
    return Promise.reject(new Error(`${file.name}: only JPEG, PNG, WebP and GIF can be read.`));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`${file.name} could not be read.`));
    reader.onload = () => {
      const result = String(reader.result);
      const comma = result.indexOf(',');
      if (comma < 0) { reject(new Error(`${file.name} could not be decoded.`)); return; }
      resolve({ mediaType, base64: result.slice(comma + 1) });
    };
    reader.readAsDataURL(file);
  });
}
