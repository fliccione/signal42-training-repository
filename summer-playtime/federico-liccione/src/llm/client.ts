/**
 * The one place this app talks to a language model.
 *
 * Two calls exist and no more: a photo becomes attributes (perception), and engine
 * output becomes a sentence (narration). Neither is allowed to decide whether an
 * outfit works or to produce a number — that is the engine's job, and keeping the
 * boundary in one file is what makes the claim checkable rather than aspirational.
 *
 * The key is supplied by the user at runtime and lives in localStorage. It is never
 * committed, never sent anywhere but api.anthropic.com, and the deployed demo is
 * fully usable without one.
 */

import Anthropic from '@anthropic-ai/sdk';

export const MODEL = 'claude-opus-5';

/** USD per million tokens for MODEL, so the cost meter is not a guess. */
export const PRICING = { inputPerMTok: 5, outputPerMTok: 25 } as const;

export function estimateCostUsd(inputTokens: number, outputTokens: number): number {
  return (inputTokens * PRICING.inputPerMTok + outputTokens * PRICING.outputPerMTok) / 1_000_000;
}

/**
 * `dangerouslyAllowBrowser` is deliberate and worth stating plainly: this app has no
 * backend, so the user's own key is used from their own browser. That is acceptable
 * for a personal tool with a key the user pasted in themselves, and it would not be
 * acceptable for a shared deployment with a key of mine — which is exactly why the
 * demo runs without a key at all.
 */
export function makeClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

export interface CallUsage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
}

export function accountFor(
  usage: { input_tokens: number; output_tokens: number },
  startedAt: number,
  now: number,
): CallUsage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    costUsd: estimateCostUsd(usage.input_tokens, usage.output_tokens),
    latencyMs: now - startedAt,
  };
}

/** Turns an SDK error into something a user can act on rather than a stack trace. */
export function explainError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return 'That API key was rejected.';
  if (error instanceof Anthropic.RateLimitError) return 'Rate limited — wait a moment and retry.';
  if (error instanceof Anthropic.BadRequestError) return `The request was rejected: ${error.message}`;
  if (error instanceof Anthropic.APIConnectionError) {
    return 'Could not reach the API. Check the connection.';
  }
  if (error instanceof Anthropic.APIError) return `API error ${error.status}: ${error.message}`;
  return error instanceof Error ? error.message : 'Something went wrong.';
}
