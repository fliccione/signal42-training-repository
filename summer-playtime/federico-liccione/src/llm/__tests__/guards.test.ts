import { describe, expect, it } from 'vitest';
import { estimateCostUsd } from '../client';
import { extractCitations } from '../narrate';
import { toItem } from '../vision';
import type { GarmentAttributes } from '../vision';

const good: GarmentAttributes = {
  label: 'charcoal wool trousers',
  category: 'bottom',
  dominant_hex: '#3f3f45',
  pattern: 'solid',
  formality: 4,
  warmth: 4,
  confidence: 0.82,
};

/**
 * The model's output is the only untrusted input in this app. A `strict` tool call
 * guarantees the *shape*; nothing guarantees the *values*. These tests pin the second
 * line of defence.
 */
describe('toItem', () => {
  it('accepts a well-formed response', () => {
    const { item, warnings } = toItem(good, 'v1');
    expect(warnings).toEqual([]);
    expect(item).toMatchObject({
      id: 'v1', category: 'bottom', pattern: 'solid', formality: 4, warmth: 4, source: 'vision',
    });
    expect(item.colors[0]!.family).toBe('grey');
    expect(item.confidence).toBeCloseTo(0.82);
  });

  it('clamps a formality outside the scale and says so', () => {
    const { item, warnings } = toItem({ ...good, formality: 9 }, 'v1');
    expect(item.formality).toBe(5);
    expect(warnings.join(' ')).toMatch(/formality came back as 9/);
  });

  it('clamps a non-numeric level to the middle of the scale', () => {
    const { item, warnings } = toItem({ ...good, warmth: 'quite warm' as unknown as number }, 'v1');
    expect(item.warmth).toBe(3);
    expect(warnings.join(' ')).toMatch(/warmth came back as/);
  });

  it('falls back on an unparseable colour rather than throwing', () => {
    const { item, warnings } = toItem({ ...good, dominant_hex: 'charcoal' }, 'v1');
    expect(item.colors[0]!.hex).toBe('#8a8a8a');
    expect(warnings.join(' ')).toMatch(/dominant_hex/);
  });

  it('accepts a hex without the leading hash, and a three-digit one', () => {
    expect(toItem({ ...good, dominant_hex: '3f3f45' }, 'v1').item.colors[0]!.hex).toBe('#3f3f45');
    expect(toItem({ ...good, dominant_hex: '#f00' }, 'v1').item.colors[0]!.family).toBe('red');
  });

  it('replaces an unknown category and an unknown pattern', () => {
    const { item, warnings } = toItem(
      { ...good, category: 'hat' as never, pattern: 'paisley' as never }, 'v1',
    );
    expect(item.category).toBe('top');
    expect(item.pattern).toBe('solid');
    expect(warnings).toHaveLength(2);
  });

  it('bounds confidence to 0..1 and treats a missing one as zero', () => {
    expect(toItem({ ...good, confidence: 4 }, 'v1').item.confidence).toBe(1);
    expect(toItem({ ...good, confidence: -1 }, 'v1').item.confidence).toBe(0);
    expect(toItem({ ...good, confidence: NaN }, 'v1').item.confidence).toBe(0);
  });

  it('caps a runaway label instead of letting it into the UI', () => {
    const { item } = toItem({ ...good, label: 'x'.repeat(500) }, 'v1');
    expect(item.label).toHaveLength(60);
  });

  it('marks the item as vision-sourced, so the UI can flag it for review', () => {
    expect(toItem(good, 'v1').item.source).toBe('vision');
  });
});

describe('extractCitations', () => {
  it('finds bracketed outfit ids', () => {
    expect(extractCitations('It works in [t1+b2+s1] and [t3+b2+s1].')).toEqual(['t1+b2+s1', 't3+b2+s1']);
  });

  it('finds none in prose without citations', () => {
    expect(extractCitations('It is a good buy.')).toEqual([]);
  });

  it('ignores brackets containing spaces, which are not ids', () => {
    expect(extractCitations('[see below] and [t1+s1]')).toEqual(['t1+s1']);
  });
});

describe('estimateCostUsd', () => {
  it('prices input and output separately', () => {
    // 1M input at $5 plus 1M output at $25
    expect(estimateCostUsd(1_000_000, 0)).toBeCloseTo(5, 6);
    expect(estimateCostUsd(0, 1_000_000)).toBeCloseTo(25, 6);
    expect(estimateCostUsd(1_000_000, 1_000_000)).toBeCloseTo(30, 6);
  });

  it('is zero for a call that never happened', () => {
    expect(estimateCostUsd(0, 0)).toBe(0);
  });
});
