# Wardrobe Auditor — Specification

> This is the directing spec. It was written before the code and is the intent the
> agent built to. Where the implementation diverged, `REVIEW.md` records why.

**Author:** Federico Liccione · **Track A Summer Build, Aug 2026**

---

## 1. The inversion

Every "AI wardrobe app" answers the same question: *what should I wear today?*
That question is easy, low-value, and already solved by looking in a mirror.

This one answers the question that actually costs money:

> **Which garment should I buy next — and which one is a waste?**

The reframing matters because the scarce resource in a wardrobe is not garments,
it is **outfits**. A garment's real value is the number of *new wearable outfits
it unlocks*, and that value is:

- **combinatorial** — it depends on everything you already own;
- **non-monotonic in price** — a €40 pair of beige chinos routinely unlocks more
  outfits than a €300 patterned jacket;
- **often exactly zero** — a garment that pairs with nothing is dead capital, and
  most people own several without knowing which ones.

None of that is visible by eye. It is, however, computable.

## 2. The user

One user, concretely: someone with 25–60 garments who is about to spend money on
clothes and cannot tell whether the purchase is redundant. Two things they can
never answer today:

1. *"What in my wardrobe is dead weight?"*
2. *"I'm in a shop holding this. Does it earn its place?"*

## 3. Non-goals

Stated up front, because each one is a tempting scope creep:

- **Not a stylist.** No taste, trend, or aesthetic judgement. It reasons about
  combinatorial coverage under explicit rules, nothing more.
- **Not a daily outfit picker.** That feature would eat the product's identity.
- **Not a social/sharing app.** No accounts, no backend, no other users.
- **Not a shopping integration.** No catalogues, prices, or affiliate links. The
  candidate garment is described by the user, not fetched.
- **No photos of people.** Flat-lay garment photos only.

## 4. Architectural commitment: the AI perceives, the engine judges

This is the load-bearing design decision and it is non-negotiable in review.

```
  photo ──▶ [ LLM vision ] ──▶ structured attributes ──▶ user confirms/corrects
                                                              │
                                                              ▼
                                                    [ combinatorial engine ]
                                                      pure, deterministic,
                                                      unit-tested, no LLM
                                                              │
                                        ┌─────────────────────┴──────────┐
                                        ▼                                ▼
                                     numbers                     [ LLM narrator ]
                                   (the answer)              (prose only, cites IDs,
                                                              forbidden to compute)
```

- **No number a user sees is ever produced by a language model.** Counts, deltas,
  verdicts and rankings all come from the deterministic engine.
- The LLM appears exactly twice: turning a photo into attributes (perception,
  which it is good at) and turning engine output into a sentence (narration,
  which it is good at). It never adjudicates compatibility and never counts.
- Every LLM-derived attribute is surfaced with its confidence and is editable.
  The engine consumes the *confirmed* attributes, never the raw model output.

This is what makes the build defensible rather than a vibe: the interesting claim
("+19 outfits") is falsifiable, reproducible, and covered by tests.

## 5. Domain model

```ts
type Category = 'top' | 'bottom' | 'full_body' | 'outerwear' | 'shoes' | 'accessory';
type Pattern  = 'solid' | 'striped' | 'checked' | 'floral' | 'graphic' | 'other';

interface Color {
  hex: string;
  family: ColorFamily;   // black|white|grey|beige|brown|navy|blue|green|olive|
                         // yellow|orange|red|pink|purple
  isNeutral: boolean;    // black, white, grey, beige, brown, navy, denim
  hsl: { h: number; s: number; l: number };
}

interface Item {
  id: string;
  label: string;                       // "beige chinos"
  category: Category;
  colors: Color[];                     // 1..3, most dominant first
  pattern: Pattern;
  formality: 1 | 2 | 3 | 4 | 5;        // 1 beachwear … 5 black tie
  warmth:    1 | 2 | 3 | 4 | 5;        // 1 hot weather only … 5 deep winter
  source: 'vision' | 'manual' | 'seed';
  confidence?: number;                 // 0..1, vision only
  photoKey?: string;                    // IndexedDB key — never committed
}
```

`accessory` items are stored but **excluded from outfit enumeration** in v1: they
multiply the space without changing the answer. Documented limitation, not an
oversight.

## 6. The engine

### 6.1 Outfit structure

An outfit is a set of items filling slots. Exactly one of two shapes is legal:

- `top + bottom + shoes` (+ optional `outerwear`)
- `full_body + shoes` (+ optional `outerwear`)

### 6.2 Validity rules

Each rule is a pure predicate returning a machine-readable failure reason, and
each has its own unit tests. Thresholds live in one `RULE_CONFIG` object so they
are tunable and visible, never scattered as literals.

| # | Rule | Definition |
|---|------|------------|
| R1 | **Structure** | One of the two legal shapes above; no slot filled twice. |
| R2 | **Formality spread** | `max(formality) − min(formality) ≤ 1` across worn items. |
| R3 | **Occasion fit** | `round(mean(formality))` falls inside the occasion's range. |
| R4 | **Warmth band** | Slot-weighted mean warmth within `tolerance` of the season target. Weights: `full_body .45, top .30, bottom .25, outerwear .35, shoes .10`, normalised over present slots. |
| R5 | **Pattern clash** | At most one non-`solid` item. |
| R6 | **Colour harmony** | At most 3 non-neutral colours. Every pair of non-neutral dominant colours must be same-family, analogous (`Δhue ≤ 30°`) or complementary (`Δhue ∈ [150°,210°]`). Neutrals pair with anything. |

Contexts enumerated: occasions `casual (1–2) · smart_casual (2–3) · work (3–4) ·
formal (4–5)` × seasons `summer (target 1.5, tol .8) · mid (3.0, tol .9) ·
winter (4.3, tol .9)` = 12 contexts.

Rule thresholds are **conventions, not truths**. They are stated here so a
reviewer can disagree with a specific number rather than with the whole idea.

### 6.3 Metrics

| Metric | Definition | Why it earns its place |
|--------|-----------|------------------------|
| `validOutfits` | Full enumeration of valid outfits per context. Hard guard at 250k combinations. | The base quantity everything else derives from. |
| `coverageMatrix` | 4 occasions × 3 seasons → count | Exposes real holes: "winter/work: 0" is the finding that changes behaviour. |
| `deadItems` | Items appearing in **zero** valid outfits, with the rule that most often blocked them | Actionable: donate these. |
| `loadBearing` | Leave-one-out Δ per item, ranked | Reveals the quiet workhorses — usually cheap neutrals. |
| `efficiency` | `validOutfits / itemCount` | One comparable number across wardrobes. |
| `gapAnalysis` | Over ~1000 generated candidate archetypes (category × colour family × formality × warmth, solid only): insert, recompute, rank by Δ; dedupe by category+family; return top 5 | **The headline.** "Buy this next." |
| `verdict(candidate)` | For one user-described garment: Δ, the specific outfits unlocked, the items it pairs with, and a verdict | **The demo.** "Should I buy this?" |

**Known bias, handled explicitly:** raw marginal-outfit count structurally
favours multiplicative slots (shoes, outerwear) — add a fifth pair of shoes and
the count jumps. Left unaddressed, gap analysis degenerates into "buy more
shoes". Mitigations, both in scope:

1. Δ is also reported **per context**, and the user sets priority weights over
   the 12 contexts; ranking uses the weighted Δ.
2. Candidates that fill a context with **zero** current coverage are ranked above
   candidates that merely widen an already-covered context.

### 6.4 Verdict taxonomy

| Verdict | Condition |
|---------|-----------|
| `unlock` | weighted Δ in the top decile of the candidate space |
| `useful` | Δ > 0 |
| `redundant` | Δ = 0 but the item is valid in ≥1 outfit (you own its equivalent) |
| `orphan` | the item appears in **no** valid outfit at all |

`orphan` is the verdict worth building the app for: the garment you were about to
buy that pairs with nothing you own.

## 7. LLM integration

### 7.1 Vision ingestion
Flat-lay photo → forced structured tool call → `Item` attributes with
per-field confidence. Schema-validated before it reaches state; a validation
failure surfaces as an editable draft, never a crash. Batch: up to 10 photos.

### 7.2 Narration
Input: engine output only (numbers + the outfit list, by ID). The prompt forbids
producing or restating any number not present in its input, and requires citing
the outfit IDs it refers to. The UI renders those citations as links to the
actual outfits, so a fabricated citation is visible immediately.

### 7.3 Guardrails and cost
- API key entered at runtime, held in `localStorage`, never written to the repo.
  The deployed demo works fully without a key via **demo mode**.
- Live cost meter: tokens in/out × model price, per call and per session.
- Every LLM call is logged to an inspectable panel (prompt, response, tokens,
  cost, latency) — "runtime AI done right" means the user can audit it.

## 8. Demo mode

A seeded 24-item synthetic wardrobe with programmatically generated flat-lay
swatches (SVG, no photo assets, no people). The deployed link is fully
explorable with zero setup and zero API key — which is what makes a two-minute
demo possible for someone who is not me.

## 9. The two-minute demo

1. Open demo mode: 24 garments, **34 wearable outfits**, efficiency 1.4.
2. Coverage matrix: `winter / work` is **0**. A hole nobody would have spotted.
3. Dead items: 3 garments in zero outfits, each with the rule that blocked it.
4. "Should I buy this?" → *charcoal wool trousers, formality 4, warmth 4* →
   **+19 outfits**, fills the winter/work hole. Verdict `unlock`.
5. Same question → *patterned silk bomber* → **+0**. Verdict `orphan`, with the
   reason: every candidate pairing fails R5 or R6.
6. Add a real garment by photo: vision fills the attributes, confidence shown,
   one field corrected by hand, engine recomputes.

## 10. Stack

TypeScript · Vite · React · Vitest. Engine is a dependency-free pure module with
no React and no network imports — that constraint is enforced by a test. State
in IndexedDB (photos) + `localStorage` (items, settings). No backend.

## 11. Acceptance criteria

- [ ] Engine is pure, deterministic, and imports nothing from React or the network.
- [ ] Every rule R1–R6 has unit tests including boundary cases at each threshold.
- [ ] `gapAnalysis` and `verdict` have tests on a fixed fixture wardrobe with
      hand-computed expected values.
- [ ] No number displayed in the UI originates from an LLM response.
- [ ] Narration citing a non-existent outfit ID is caught and flagged in the UI.
- [ ] Demo mode is fully usable with no API key.
- [ ] No key, token, or personal photo in git history.
- [ ] Cold start on the deployed link to first insight: under 30 seconds.
- [ ] `CLAUDE.md` lets a fresh model make a correct change without reading source.

## 12. Build order

1. Engine + rules + tests (no UI). The product is worthless if this is wrong.
2. Seed wardrobe + metrics + gap analysis + verdict, verified in tests.
3. UI: wardrobe grid, coverage matrix, dead items, "Should I buy this?".
4. LLM vision ingestion.
5. LLM narration + cost meter + call log.
6. Deploy, README, review pass.

Phases 1–3 are the product. 4–5 are the "put AI inside it" head start. If time
runs out, it ships at the end of any phase — never mid-phase.
