/**
 * Engine output -> a sentence.
 *
 * The deterministic explanation in the UI is always present and always correct; this
 * is an optional second voice on top of it. The guard rails matter more than the prose:
 *
 *  - the model is given the numbers, never asked to compute them;
 *  - it must cite outfit ids in [brackets], and every citation is checked against the
 *    ids that were actually passed in — a fabricated one is surfaced, not hidden;
 *  - it is told, explicitly, not to state a figure that is not in its input.
 *
 * A narration that fails the citation check is still shown, flagged. Hiding it would
 * make the guard invisible, and the point of the guard is that you can see it working.
 */

import type Anthropic from '@anthropic-ai/sdk';
import type { CandidateVerdict } from '../engine/gap';
import type { Item } from '../engine/types';
import { MODEL, accountFor } from './client';
import type { CallUsage } from './client';

export interface Narration {
  text: string;
  /** Outfit ids the model cited that were not in its input. Empty is the good case. */
  fabricatedCitations: string[];
  citedIds: string[];
  usage: CallUsage;
  prompt: string;
}

const SYSTEM = [
  'You explain the output of a wardrobe analysis engine to its owner, in at most three sentences.',
  'You are given every figure you are allowed to use. Do not compute, estimate, or invent any',
  'number, and do not restate a number that is not in the input.',
  'Refer to specific outfits by their id in square brackets, e.g. [t1+b2+s1].',
  'Only cite ids that appear in the input.',
  'Be plain and concrete. Do not compliment the wardrobe or the reader.',
].join(' ');

function buildPrompt(verdict: CandidateVerdict, wardrobe: readonly Item[]): string {
  const nameOf = (id: string) => wardrobe.find((i) => i.id === id)?.label ?? id;
  const outfits = verdict.sampleOutfits.map((outfit) => {
    const parts = [outfit.fullBody, outfit.top, outfit.bottom, outfit.outerwear, outfit.shoes]
      .filter((i): i is Item => Boolean(i))
      .map((i) => (i.id === verdict.candidate.id ? 'THE CANDIDATE' : nameOf(i.id)));
    return `  [${outfit.id}] = ${parts.join(' + ')}`;
  });

  return [
    `Candidate garment being considered: ${verdict.candidate.label}`,
    `Engine verdict: ${verdict.verdict}`,
    `New outfits it would add: ${verdict.delta}`,
    `Outfits a garment in this slot could possibly join: ${verdict.capacity}`,
    `Existing garments it can be worn with: ${verdict.pairsWith.length}`
      + (verdict.pairsWith.length ? ` (${verdict.pairsWith.map((i) => i.label).join(', ')})` : ''),
    verdict.fillsEmptyContexts.length
      ? `Occasions it would cover that are currently empty: ${verdict.fillsEmptyContexts.join(', ')}`
      : 'It does not cover any currently empty occasion.',
    verdict.blockedReason ? `Why nothing works with it: ${verdict.blockedReason}` : null,
    outfits.length ? `Example outfits it appears in:\n${outfits.join('\n')}` : null,
    '',
    'Write the explanation.',
  ].filter(Boolean).join('\n');
}

/** Any [id] the model wrote. */
export function extractCitations(text: string): string[] {
  return [...text.matchAll(/\[([^\][\s]+)\]/g)].map((m) => m[1]!);
}

export async function narrateVerdict(
  client: Anthropic,
  verdict: CandidateVerdict,
  wardrobe: readonly Item[],
  now: () => number = () => Date.now(),
): Promise<Narration> {
  const startedAt = now();
  const prompt = buildPrompt(verdict, wardrobe);

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: SYSTEM,
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content: prompt }],
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();

  const allowed = new Set(verdict.sampleOutfits.map((o) => o.id));
  const citedIds = extractCitations(text);
  const fabricatedCitations = [...new Set(citedIds.filter((id) => !allowed.has(id)))];

  return {
    text,
    citedIds,
    fabricatedCitations,
    usage: accountFor(response.usage, startedAt, now()),
    prompt,
  };
}
