# Wardrobe Auditor

**Which garment should I buy next — and which one is a waste?**

Track A Summer Build · Federico Liccione · August 2026

🔗 **[Live demo](https://fliccione.github.io/wardrobe-auditor/)** — fully explorable, no
API key, no sign-up.

![The verdict](docs/screenshot-verdict.png)

---

## The inversion

Every AI wardrobe app answers *what should I wear today?* — a question that is easy,
low-value, and already solved by a mirror.

This one answers the question that costs money. The scarce resource in a wardrobe is not
garments, it is **outfits**, and a garment's real value is the number of new wearable
outfits it unlocks. That value is combinatorial, it is not monotonic in price, and it is
sometimes exactly zero. None of it is visible by eye. All of it is computable.

## The architecture that makes it more than a vibe

```
  photo ──▶ [ LLM vision ] ──▶ attributes ──▶ you confirm or correct
                                                     │
                                                     ▼
                                        [ combinatorial engine ]
                                         pure · deterministic
                                         138 tests · no model
                                                     │
                                    ┌────────────────┴──────────┐
                                    ▼                           ▼
                                 numbers                 [ LLM narrator ]
                               (the answer)          prose only · cites ids ·
                                                      forbidden to compute
```

**No number you see came from a language model.** The model is used exactly twice — to
read a photo, and to put a verdict into a sentence — and never in between. It is not
asked whether an outfit works, and it is not asked to count. That is what makes "+16
outfits" a falsifiable claim rather than a plausible one: it is enumerated, reproducible,
and you can open the list.

Enforced, not promised: `src/engine/__tests__/purity.test.ts` fails if an engine module
imports anything outside itself or touches the network, storage, the clock, or a random
number generator.

## What it found in the demo wardrobe

24 garments, 925 structural combinations, checked against six rules across twelve
occasion × season contexts. Every figure below is printed by
`npx vite-node scripts/measure.ts`.

| | |
|---|---|
| Wearable outfits | **300** |
| Outfits per garment | 13.0 |
| Occasions with nothing to wear | **1 of 12** — `formal / summer` |
| Garments in no outfit at all | 0 |
| Garments below 5% usage | 3 — red graphic tee (8/300), brown derbies (10), floral dress (12) |
| Most load-bearing garment | white leather sneakers — losing them costs **108 outfits**, 36% of everything wearable |

![Coverage](docs/screenshot-coverage.png)

### Should I buy this?

| Candidate | Δ outfits | Verdict | Why |
|---|---|---|---|
| Black smart dress, lightweight | **+16** of 25 possible | `unlock` | 64% of the slot, and it fills `formal / summer` |
| Charcoal wool trousers | +12 of 175 | `useful` | pairs with 6 garments you own |
| **Another pair of white sneakers** | **+108** of 185 | `redundant` | the biggest number in the app, and the wrong answer — you already own its equivalent |
| Yellow formal jacket | **+0** | `orphan` | `R2: formality spread of 3 is too wide` |

That third row is the product in one line: **the largest number is the worst buy.**

## The two-minute demo

1. **Should I buy this?** — a black smart dress, lightweight: **+16 outfits**, fills the
   one occasion you have nothing for. Verdict `buy it`.
2. Switch it to a **yellow formal jacket**: **+0**, verdict `don't buy it`, with the rule
   that blocked it — nothing you own is within one step of its formality.
3. Switch to **another pair of white sneakers**: **+108** — the biggest Δ in the app —
   verdict `you already own this`.
4. **Coverage matrix**: 300 outfits, and `formal / summer` is a dashed red zero.
5. **Buy this next**: five slots, four of them filling that hole. Every one is a
   neutral — and the page explains why that is the finding, not a glitch.
6. **Dead capital**: the red graphic tee is in 8 of 300 outfits.
7. **Read a garment from a photograph**: the model fills the attributes and shows its
   confidence; correct one field by hand and the engine recomputes.

## Running it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 152 tests, ~3s
npm run build
```

The photo-reading feature needs an Anthropic API key, entered at runtime and kept in
`localStorage`. It is never committed, it is sent only to `api.anthropic.com`, and
everything else works without it. The deployed demo needs no key at all.

## The craft

Track A asked for the thinking to travel with the code:

| | |
|---|---|
| [`SPEC.md`](SPEC.md) | The spec that directed it, written before the code. Includes the bias it predicted in its own ranking. |
| [`REVIEW.md`](REVIEW.md) | The review pass, by risk tier. Five defects — including one that inflated the product's headline number by 50%, and one that turned out to have no measurable impact at all. |
| [`CLAUDE.md`](CLAUDE.md) | Invariants, gotchas, and the decisions that look like bugs but aren't — so a fresh model can pick this up tomorrow. |
| `git log` | The trail. Each commit message records what the tests caught. |

Three of the five defects were found by tests, one by reading the rendered page, and one
by measuring an output the spec had already warned about. The spec's prediction was right
and its proposed remedy was wrong, which is written down in `REVIEW.md` rather than
quietly corrected.

## Stack

TypeScript · Vite · React · Vitest · `@anthropic-ai/sdk` (`claude-opus-5`). No backend,
no accounts, no photographs in the repo — the 24 demo garments are drawn from their own
attributes as SVG, which makes each swatch a picture of exactly what the engine reasons
about.

![The wardrobe](docs/screenshot-wardrobe.png)
