# REVIEW.md — the review pass

Track A, session A5: *read every line, spot-check by risk tier*. This is the record of
what the check found. It is organised by risk tier rather than by file, because that is
where the check earned its keep — the interesting defects were all in tier 1, and the
tier-3 code was never worth reading line by line.

**On self-review.** Most of what follows was written by the agent that wrote the code,
and a model grading its own homework is worth very little on its own. What raises it
above that is that every claim below is either (a) pinned by a test that fails if the
claim is false, or (b) a measurement that can be re-run with one command. The section
**"What a human still has to check"** at the end is the part that cannot be delegated,
and it is deliberately short and specific so that it actually gets done.

---

## Risk tiers

| Tier | What | Why | Coverage |
|------|------|-----|----------|
| **1** | `src/engine/` — rules, enumeration, metrics, gap analysis | Every number the product asserts. A wrong figure here is an invisible, confident lie that a user spends money on. | 1,240 lines src / 919 lines tests / **138 tests** |
| **2** | `src/llm/` — model input and output | Untrusted output crossing into the system. Failure is loud (a crash) or subtle (a plausible wrong attribute). | 370 / 106 / **14 tests** |
| **3** | `src/ui/`, `src/state/` | Wrong pixels. Recoverable, visible, cheap. | 1,422 / 0 / reviewed by looking |

Tier 3 has no automated tests on purpose. The check for it was rendering the page and
reading it — which found two defects a unit test would not have (see D3, D4).

---

## Defects found

### D1 — `enumerateStructural` inflated every marginal-value figure  · tier 1 · **critical**

Pinning a garment did not suppress the alternative outfit shape. Asking for "outfits
containing this dress" also yielded every `top + bottom + shoes` combination, none of
which contain the dress.

Since the marginal value of a purchase *is* that restricted enumeration, this inflated
the headline number of the entire product. On the seed wardrobe the over-count was
84 vs a true 56 — a 50% overstatement.

- **Found by:** the leave-one-out invariant test, which compares the restricted
  enumeration against a full recount for every garment in the seed wardrobe. It was
  written as a correctness check on an optimisation and immediately caught a
  correctness bug in the thing being optimised.
- **Fixed:** `skipSeparates` / `skipFullBody` in `enumerate.ts`.
- **Pinned:** `enumerate.test.ts > the leave-one-out invariant`, plus two shape-specific
  tests.

This is the defect that justifies the whole exercise. It was not visible in the UI, it
produced plausible numbers, and no amount of reading the page would have surfaced it.

### D2 — off-white classified as olive · tier 1 · moderate

`classifyFamily` keyed the greyscale decision on HSL saturation. At extreme lightness
the saturation denominator collapses, so `#f5f5f0` reports `s ≈ 0.2` at hue 60° and
classified as **olive** — a non-neutral. A white shirt was therefore subject to R6 clash
checks against every colour in the wardrobe.

- **Found by:** the first table-driven test written for `classifyFamily`, on the first
  run. The value came from the seed wardrobe, so this would have shipped.
- **Fixed:** greyscale now keys on chroma (`max−min`), which has no degeneracy at the
  extremes.
- **Pinned:** `color.test.ts > the near-white trap`, which asserts the misleading
  saturation *and* the stable chroma, so the reason survives the fix.

### D3 — camel and tan leather classified as orange · tier 1 · moderate, **no measured impact**

The warm band's saturation cut-off was `0.45`. Camel (`#c9a870`) and tan leather
(`#5a3a22`) both sit at `0.452`. Both classified as `orange`, which is not a neutral,
so R6 subjected a camel coat and a pair of brown brogues to clash checks against every
colour in the wardrobe.

- **Found by:** reading the rendered wardrobe grid, which prints each garment's
  computed family under its swatch. No test was going to find this — the values were
  wrong but internally consistent.
- **Measured impact on the seed wardrobe: none.** Total outfits stayed at 300 and the
  derbies stayed at 10. R2 (formality spread) was already excluding every pairing that
  R6 would have blocked, so the bug was fully masked. Stated plainly because the
  temptation to write this up as a fix worth 20 outfits was real, and it would have
  been false.
- **Fixed anyway:** the band now runs to `0.62`. It will bite a wardrobe with more
  colour in it, and the fix is one constant.
- **Pinned:** `color.test.ts > the earth-tone trap`, which also asserts that saturated
  oranges are *not* swallowed by the widened band.

### D4 — CSS class collision silently broke the coverage matrix · tier 3 · low

`.row` is the list-row component (`display: flex`, border, radius, background). The
coverage matrix reused `row` as its header modifier, so `<th class="row">` inherited all
of it — collapsing every row label to a 20px flex box with a stray rounded outline and
top-aligning it against a 75px cell.

- **Found by:** looking at a screenshot, not believing the stray circles, and reading
  the computed styles out of the DOM rather than guessing at the cause. Guessing was
  tried first and was wrong.
- **Fixed:** renamed to `rowhead`.
- **Not pinned:** no test. Correctly untested — a visual regression test for this would
  cost more than the defect.

### D5 — the ranking recommended five pairs of shoes · tier 1 · design defect

Not a coding error: the spec predicted it (`§6.3, "Known bias"`) and the two mitigations
it proposed were **both insufficient**. Measured, the top five recommendations were five
shades of the same pair of shoes, all with an identical Δ of 108, and a genuinely good
pair of trousers could not clear the `unlock` bar because a global 90th percentile is
dominated by multiplicative slots.

- **Found by:** running `scripts/measure.ts` and reading the output. The spec's
  prediction was right and its remedy was wrong, which is the more useful outcome.
- **Fixed** with two changes the spec did not anticipate:
  - `slotCapacity()` — Δ is divided by the combinations a garment of that category
    *could* have joined, so a top competes with a jacket on equal terms.
  - per-category `unlock` thresholds, plus a cap of one recommendation per slot.
- **Result:** the list is now five different slots, four of which fill the one genuinely
  empty context, and the Δ=108 shoes rank last.
- **Pinned:** `gap.test.ts > does not collapse into "buy more shoes"` and
  `> ranks a garment that fills an empty context above a higher-delta one that does not`.

---

## Divergences from the spec, and why

| Spec said | Built | Why |
|---|---|---|
| `loadBearing` via leave-one-out re-enumeration | A single counting pass over the valid outfits | Exactly equivalent, not an approximation — removing a garment removes precisely the outfits containing it. The equivalence is itself tested (D1's invariant), which is stronger than trusting the identity. |
| `deadItems` — "most people own several without knowing which ones" | `deadItems` **and** `underused` | The claim was false when measured: the seed wardrobe has **zero** garments in no outfit. Dead capital is a long tail (3 garments below 5% usage), so that is what the product reports. The zero case is still handled because it does happen. |
| §9 demo: "34 outfits, 3 dead items, +19 for charcoal trousers" | 300 outfits, 0 dead, 3 underused, `formal/summer` empty, +16 for a black smart dress | Those spec numbers were invented before the engine existed. Everything quoted in `README.md` now comes from `scripts/measure.ts`. |
| Global `unlockThreshold` | Per-category thresholds | See D5. |
| Archetype label `"warm grey tailored trousers"` | `"grey tailored trousers, warm"` | "light black tailored top" reads as a shade of black rather than a weight. |

---

## Checked and found correct

- **Every threshold is named.** No bare numeric literal inside a rule; all of them are
  in `RULE_CONFIG`, `CLASSIFY`, `HARMONY`, `OCCASIONS`, `SEASONS`. A reviewer can
  disagree with `maxFormalitySpread = 1` without arguing about the idea.
- **Engine purity is mechanical, not aspirational.** 23 tests assert that no engine
  module imports outside `./` or touches `fetch`, `window`, `document`, `localStorage`,
  `indexedDB`, `Date.now`, `Math.random`, `new Date`, or `console`; plus determinism,
  order-independence, and non-mutation of the input wardrobe.
- **The hand-computed fixture agreed with the engine first time.** `metrics.test.ts`
  predicts, by hand, that a 3-garment neutral wardrobe at formality 3 and warmth 2 is
  valid in exactly two of twelve contexts (`smart_casual/summer`, `work/summer`) and
  gives the arithmetic. It passed on the first run, which is the strongest single signal
  that R3 and R4 do what §6.2 says.
- **The combinatorial guard fires** rather than freezing the tab, and the UI explains it.
- **Untrusted model output is re-validated after a `strict` tool call.** Formality 9 is
  clamped with a visible warning; `"charcoal"` as a hex falls back; an unknown category
  is replaced; a 500-character label is truncated. All 14 cases tested.
- **The citation guard is visible when it fires.** A fabricated outfit id is displayed,
  not swallowed — with a note that the numbers are unaffected because they never came
  from the model.
- **No secret and no photograph in the history.** `git log -p` carries no key; the
  `.gitignore` blocks image extensions with one allowlisted exception for the README
  screenshots.

---

## Weaknesses accepted knowingly

1. **The rules are not fashion.** R1–R6 encode a defensible reading of coherence, not
   taste. A patterned garment with a second subtle pattern is legal in life and illegal
   here (R5). This is stated in the product, not hidden.
2. **Accessories are excluded from enumeration.** Documented; they would multiply the
   space without changing the answer.
3. **Δ counts outfits, not wearings.** Two outfits that differ only by shoes count as
   two. Slot normalisation reduces the distortion but does not remove it.
4. **`hasEquivalent` is an exact-archetype match.** A near-duplicate one formality step
   away is not caught, so `redundant` under-fires.
5. **`sampleOutfits` is capped at 6** and the cap is stated in the UI ("show 6 of the
   outfits it unlocks"). `pairsWith` is deliberately computed from the full enumeration
   instead, and there is a test asserting it exceeds what the samples could name.
6. **No UI tests.** Tier 3. The two UI defects found (D3's surface, D4) were both found
   by looking, and a visual regression suite would cost more than it saves here.

---

## What a human still has to check

The parts a self-review cannot cover. Short on purpose.

1. **Are R2 and R4 right?** Every measured result flows through them, and D3 showed R2
   is strict enough to mask an R6 bug entirely. Open `contexts.ts` and `RULE_CONFIG`
   and decide whether `maxFormalitySpread = 1` and the winter band of `4.3 ± 0.9` match
   how you actually dress. If they do not, the numbers are precise and wrong.
2. **Does the seed wardrobe resemble a real one?** The whole demo rests on it. It was
   written to be plausible, not sampled from anything.
3. **Read `gap.ts` `scoreCandidate` line by line.** It is the one function whose output
   a user spends money on, and the slot-normalisation fix in D5 was designed by the
   agent that had just got the same ranking wrong.
4. **Spend real money once.** Ingest four or five actual garments by photograph and
   check whether the attributes are right. Nothing in the 152 tests touches the network,
   so vision accuracy is entirely unverified — the tests only prove that a *wrong*
   answer cannot corrupt the engine.

---

## Open items

- Vision ingestion has never been run against the live API. Guard rails are tested;
  accuracy is not.
- `underused` uses a fixed 5% cutoff. A percentile would be better on small wardrobes.
- Photos are read to base64 and discarded — `photoKey`/IndexedDB is modelled in the
  types but not wired up, so a garment added from a photo shows a generated swatch
  rather than the photo.
- `redundant` could use a distance metric instead of exact-archetype matching (see
  accepted weakness 4).
- Context priority weights are session state and are not persisted per context set.
