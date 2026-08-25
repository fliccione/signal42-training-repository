# CLAUDE.md — Wardrobe Auditor

Context for an agent picking this repo up cold. Read `SPEC.md` for *why* the product
is shaped this way; this file is *how* to work in it without breaking the thing that
makes it worth anything.

## What this is in one line

A combinatorial audit of a wardrobe that answers "which garment should I buy next, and
which one is a waste?" by enumerating every outfit the wardrobe can produce.

## Commands

```bash
npm install
npm run dev         # vite dev server
npm test            # vitest, 152 tests, ~3s
npm run test:watch
npm run build       # tsc -b && vite build
npx vite-node scripts/measure.ts   # print the engine's read of the seed wardrobe
```

`npm run build` typechecks first and will fail on a type error. `npm test` is fast
enough that there is no reason to skip it.

## The one rule that matters

**No number a user sees may originate from a language model.**

The engine (`src/engine/`) is pure, deterministic, and computes every figure. The model
appears in exactly two places (`src/llm/`): reading a photo into attributes, and turning
engine output into a sentence. It never adjudicates compatibility and never counts.

`src/engine/__tests__/purity.test.ts` enforces the first half mechanically — engine
modules may import nothing outside `./`, and may not touch `fetch`, `window`,
`document`, `localStorage`, `indexedDB`, `Date.now`, `Math.random`, `new Date`, or
`console`. If you need one of those in the engine, you are solving the problem in the
wrong layer.

If you are asked to "let the AI decide" something the engine currently decides, push
back and say why: the product's only real claim is that "+19 outfits" is checkable.

## Layout

```
src/engine/     pure, deterministic, no React, no network, no clock
  types.ts      domain model
  color.ts      hex -> HSL, family classification, harmony geometry
  contexts.ts   the 12 occasion x season contexts (thresholds live here)
  rules.ts      R1-R6 + RULE_CONFIG (every threshold, one object)
  enumerate.ts  outfit enumeration, the combinatorial guard
  metrics.ts    coverage, usage, dead/underused, per-garment analysis
  gap.ts        candidate space, slot capacity, scoring, the buy/don't-buy verdict
  seed.ts       the 24-garment demo wardrobe
src/llm/        the only place a model is called
  client.ts     SDK client, model id, pricing, error translation
  vision.ts     photo -> attributes (forced strict tool call + re-validation)
  narrate.ts    engine output -> prose (citation guard)
src/state/      reducer + context, localStorage persistence
src/ui/         React, one panel per finding
scripts/        measure.ts, ad-hoc
```

## Engine invariants — break these and the product lies

1. **`outfitsContaining(w, x)` == the outfits a wardrobe loses if `x` is removed.**
   Everything cheap in this codebase rests on it: marginal value of a purchase and
   leave-one-out cost are the *same* computation. Pinned by
   `enumerate.test.ts > the leave-one-out invariant`, which checks it against a full
   recount for every garment in the seed wardrobe. If you touch
   `enumerateStructural`, run that test.

2. **The two outfit shapes are mutually exclusive.** `top + bottom + shoes` or
   `full_body + shoes`. Pinning a garment to one shape must suppress the other —
   this was a real bug: "outfits containing this dress" was also yielding every
   top+bottom combination, silently inflating every marginal-value figure.

3. **Ranking uses the slot-normalised score, never raw Δ.** Shoes and outerwear sit
   in multiplicative slots and win every raw count. `slotCapacity()` divides Δ by the
   combinations a garment of that category *could* have joined. Rank on `score`;
   display `delta`. Before this, the top five recommendations were five shades of the
   same pair of shoes.

4. **The `unlock` threshold is per category.** A global percentile is dominated by
   shoes, so excellent trousers can never clear it. `analyseGaps` returns
   `unlockThresholdByCategory`; pass it to `judgeCandidate`.

5. **Accessories are stored but excluded from enumeration.** Documented v1 limitation
   (`WEARABLE_CATEGORIES`), not an oversight. They would multiply the space without
   changing the answer. They must never appear in `deadItems`.

6. **Thresholds are conventions, and they live in `RULE_CONFIG`, `CLASSIFY`,
   `HARMONY`, `OCCASIONS`, `SEASONS`.** No bare numeric literal inside a rule. A
   reviewer must be able to disagree with a specific number rather than the idea.

## Colour classification gotchas

Both of these were real bugs; both have regression tests.

- **Greyscale keys on chroma, not HSL saturation.** At extreme lightness the
  saturation denominator collapses: off-white `#f5f5f0` reports `s≈0.2` at hue 60°,
  which a saturation-based classifier reads as *olive*.
- **The warm band (hue 20–50°) runs to `s ≤ 0.62`.** At 0.45, camel (`#c9a870`) and
  tan leather (`#5a3a22`) both landed in `orange` — and orange is not a neutral, so R6
  subjected a camel coat and brown brogues to clash checks against everything.

If you widen a colour band, check `colorsHarmonise` fallout: neutrality is what
decides whether R6 applies at all, so a reclassification changes outfit counts.

## Working with the LLM layer

- Model is `claude-opus-5`, set once in `src/llm/client.ts` alongside its pricing.
  Change both together or the cost meter lies.
- **Do not disable thinking on this model.** With `thinking: {type: 'disabled'}` it can
  write a tool call into visible text instead of a `tool_use` block — which is exactly
  the failure mode that breaks vision ingestion. Both calls leave thinking at its
  adaptive default and use `output_config: {effort: 'low'}` instead.
- A `strict` tool call guarantees shape, not value. `toItem()` re-validates everything
  and surfaces warnings; keep it that way and add a test when you add a field.
- Narration must never be given the ability to state a number that is not in its
  input, and its citations must stay checkable against the ids passed in.

## Product decisions that look like bugs

- **Recommendations come back all-neutral.** Correct: under R6 a neutral pairs with
  everything, so it joins outfits a saturated colour is locked out of. The UI explains
  this rather than hiding it. Do not add colour diversity to the ranking to make the
  list look nicer — that would be decorating over the finding.
- **The seed wardrobe has zero dead garments.** The original pitch assumed wardrobes
  are full of orphans. Measured, that was false for a coherent 24-garment wardrobe.
  Dead capital shows up as a long tail, which is what `underused` reports. Do not plant
  an artificial orphan in the seed to make the panel look busier.
- **A duplicate pair of white sneakers scores +108** — the largest Δ in the app — and
  is still returned as `redundant`. That is the product working, and it is the best
  beat in the demo.

## Don'ts

- Don't add a "what should I wear today?" feature. `SPEC.md §3` rules it out; it would
  eat the product's identity.
- Don't add a backend, accounts, or a shopping-catalogue integration.
- Don't commit an API key, a photograph, or a `.env`. `.gitignore` blocks image
  extensions for this reason; `docs/screenshot-*.png` is the one allowlisted exception.
- Don't loosen `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` to make a
  type error go away.
- Don't make the engine async. It runs in ~400 ms over ~1,900 candidates and that is
  the budget.

## State of things

Complete through phase 5 of `SPEC.md §12`. `REVIEW.md` records what the review pass
found. Known open items are listed at the end of `REVIEW.md` — read those before
proposing improvements, since the obvious ones are already written down.
