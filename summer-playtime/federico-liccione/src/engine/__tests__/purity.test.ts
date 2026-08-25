import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyseGaps } from '../gap';
import { analyseWardrobe } from '../metrics';
import { SEED_WARDROBE } from '../seed';

/**
 * SPEC.md §10 and the first acceptance criterion: the engine is a pure function of
 * its inputs. That is what makes every number the UI shows falsifiable, so it is
 * worth enforcing mechanically rather than by convention.
 */
const ENGINE_DIR = join(__dirname, '..');

interface SourceFile { name: string; source: string }

const sourceFiles: SourceFile[] = readdirSync(ENGINE_DIR)
  .filter((name: string) => name.endsWith('.ts'))
  .map((name: string) => ({ name, source: readFileSync(join(ENGINE_DIR, name), 'utf8') }));

/** it.each wants tuples, and tuples keep the parameter typed. */
const fileCases: Array<[string, string]> = sourceFiles.map((f) => [f.name, f.source]);

describe('engine purity', () => {
  it('has source files to check', () => {
    expect(sourceFiles.length).toBeGreaterThan(5);
  });

  it.each(fileCases)('%s imports nothing outside the engine', (name, source) => {
    const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]!);
    for (const specifier of imports) {
      expect(specifier, `${name} imports ${specifier}`).toMatch(/^\.\//);
    }
  });

  it.each(fileCases)('%s touches no ambient browser or clock API', (name, source) => {
    // Date.now / Math.random would make results irreproducible; storage and fetch
    // would make them depend on the environment. None belong in the engine.
    for (const forbidden of [
      /\bfetch\s*\(/, /\bwindow\b/, /\bdocument\b/, /\blocalStorage\b/,
      /\bindexedDB\b/, /\bDate\.now\b/, /\bMath\.random\b/, /\bnew Date\b/,
      /\bconsole\./,
    ]) {
      expect(source, `${name} matches ${forbidden}`).not.toMatch(forbidden);
    }
  });
});

describe('engine determinism', () => {
  it('returns identical reports for identical input', () => {
    const a = analyseWardrobe(SEED_WARDROBE);
    const b = analyseWardrobe(SEED_WARDROBE);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('is insensitive to the order garments were added in', () => {
    const reversed = [...SEED_WARDROBE].reverse();
    const forward = analyseWardrobe(SEED_WARDROBE);
    const backward = analyseWardrobe(reversed);

    expect(backward.totalOutfits).toBe(forward.totalOutfits);
    expect(backward.coverage).toEqual(forward.coverage);
    expect(backward.emptyContexts).toEqual(forward.emptyContexts);
    // usage is per-garment, so compare as a map rather than a list
    const asMap = (r: typeof forward) =>
      Object.fromEntries(r.usage.map((u) => [u.item.id, u.outfitCount]));
    expect(asMap(backward)).toEqual(asMap(forward));
  });

  it('produces the same recommendations twice', () => {
    const first = analyseGaps(SEED_WARDROBE).recommendations.map((r) => r.candidate.id);
    const second = analyseGaps(SEED_WARDROBE).recommendations.map((r) => r.candidate.id);
    expect(second).toEqual(first);
  });

  it('does not mutate the wardrobe it is given', () => {
    const snapshot = JSON.stringify(SEED_WARDROBE);
    analyseGaps(SEED_WARDROBE);
    analyseWardrobe(SEED_WARDROBE);
    expect(JSON.stringify(SEED_WARDROBE)).toBe(snapshot);
  });
});
