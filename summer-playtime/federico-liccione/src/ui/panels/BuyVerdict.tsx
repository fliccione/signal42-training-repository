import { useMemo, useState } from 'react';
import { explainError, makeClient } from '../../llm/client';
import { narrateVerdict } from '../../llm/narrate';
import type { Narration } from '../../llm/narrate';
import { useAppState, useDispatch } from '../../state/store';
import { FAMILY_SWATCHES, judgeCandidate, makeCandidate } from '../../engine/gap';
import type { GapAnalysis } from '../../engine/gap';
import type { Category, ColorFamily, Formality, Item, Outfit, Pattern, Warmth } from '../../engine/types';
import { CATEGORY_LABEL, FORMALITY_SCALE, WARMTH_SCALE, describeContext } from '../labels';
import { Swatch } from '../Swatch';

const CATEGORIES: Category[] = ['top', 'bottom', 'full_body', 'outerwear', 'shoes'];
const FAMILIES = Object.keys(FAMILY_SWATCHES) as ColorFamily[];
const PATTERNS: Pattern[] = ['solid', 'striped', 'checked', 'floral', 'graphic'];
const LEVELS = [1, 2, 3, 4, 5] as const;

function Scale<T extends number>({
  value, onChange, hint,
}: { value: T; onChange: (next: T) => void; hint: string }) {
  return (
    <>
      <div className="scale">
        {LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            aria-pressed={level === value}
            onClick={() => onChange(level as unknown as T)}
          >
            {level}
          </button>
        ))}
      </div>
      <div className="scale-hint">{hint}</div>
    </>
  );
}

function outfitItems(outfit: Outfit): Item[] {
  return [outfit.fullBody, outfit.top, outfit.bottom, outfit.outerwear, outfit.shoes]
    .filter((i): i is Item => Boolean(i));
}

const STAMP_WORDS: Record<string, string> = {
  unlock: 'buy it',
  useful: 'it earns its place',
  redundant: 'you already own this',
  orphan: "don't buy it",
};

/**
 * "Should I buy this?" — the one question the product exists to answer.
 *
 * Note what does *not* happen here: no language model is consulted to reach the
 * verdict. The delta, the pairings and the stamp all come from the engine, so the
 * claim on screen is one the user can check against the outfit list underneath it.
 */
export function BuyVerdict({ wardrobe, gaps }: { wardrobe: readonly Item[]; gaps: GapAnalysis }) {
  const { apiKey } = useAppState();
  const dispatch = useDispatch();
  const [narration, setNarration] = useState<Narration | null>(null);
  const [narrating, setNarrating] = useState(false);
  const [narrationError, setNarrationError] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>('bottom');
  const [family, setFamily] = useState<ColorFamily>('grey');
  const [formality, setFormality] = useState<Formality>(4);
  const [warmth, setWarmth] = useState<Warmth>(4);
  const [pattern, setPattern] = useState<Pattern>('solid');

  const candidate = useMemo<Item>(() => {
    const base = makeCandidate(category, family, formality, warmth, 'candidate');
    return pattern === 'solid' ? base : { ...base, pattern };
  }, [category, family, formality, warmth, pattern]);

  const verdict = useMemo(
    () => judgeCandidate(wardrobe, candidate, { unlockThresholdByCategory: gaps.unlockThresholdByCategory }),
    [wardrobe, candidate, gaps],
  );

  const percentOfSlot = verdict.capacity === 0 ? 0 : Math.round(100 * verdict.saturation);

  // The narration describes one specific verdict, so it is discarded the moment the
  // candidate changes. Stale prose next to fresh numbers would be worse than none.
  const candidateKey = candidate.label;
  const [narratedFor, setNarratedFor] = useState<string | null>(null);
  const narrationIsStale = narratedFor !== null && narratedFor !== candidateKey;

  const narrate = async () => {
    if (!apiKey) return;
    setNarrating(true);
    setNarrationError(null);
    try {
      const result = await narrateVerdict(makeClient(apiKey), verdict, wardrobe);
      setNarration(result);
      setNarratedFor(candidateKey);
      dispatch({
        type: 'logCall',
        call: {
          id: `narrate-${Date.now()}`,
          kind: 'narration',
          model: 'claude-opus-5',
          inputTokens: result.usage.inputTokens,
          outputTokens: result.usage.outputTokens,
          costUsd: result.usage.costUsd,
          latencyMs: result.usage.latencyMs,
          prompt: result.prompt,
          response: result.text,
          at: new Date().toISOString(),
        },
      });
    } catch (error) {
      setNarrationError(explainError(error));
    } finally {
      setNarrating(false);
    }
  };

  return (
    <div className="hero">
      <div className="card">
        <label className="field">
          <span>What is it</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>

        <label className="field">
          <span>Colour</span>
          <select value={family} onChange={(e) => setFamily(e.target.value as ColorFamily)}>
            {FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>

        <label className="field">
          <span>Pattern</span>
          <select value={pattern} onChange={(e) => setPattern(e.target.value as Pattern)}>
            {PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>

        <div className="field">
          <span>How formal</span>
          <Scale value={formality} onChange={setFormality} hint={FORMALITY_SCALE[formality]} />
        </div>

        <div className="field">
          <span>How warm</span>
          <Scale value={warmth} onChange={setWarmth} hint={WARMTH_SCALE[warmth]} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
          <Swatch item={candidate} size={96} plinth />
        </div>
      </div>

      <div className="card verdict">
        <div className="verdict-headline">
          <div className="verdict-delta">
            {verdict.delta > 0 ? '+' : ''}{verdict.delta}
            <small> outfits</small>
          </div>
          <span className={`stamp ${verdict.verdict}`}>{STAMP_WORDS[verdict.verdict]}</span>
        </div>

        <p className="verdict-because">
          {verdict.delta === 0 ? (
            <>Nothing in your wardrobe can be worn with this. It would sit unused from the day you bought it.</>
          ) : verdict.verdict === 'redundant' ? (
            <>
              It works — <strong>{verdict.delta} outfits</strong>, {percentOfSlot}% of what this slot could offer.
              But you already own a garment with the same colour, formality and weight, so almost none of
              those outfits are genuinely new to you.
            </>
          ) : (
            <>
              It joins <strong>{verdict.delta}</strong> of the {verdict.capacity} outfits a{' '}
              {CATEGORY_LABEL[category].toLowerCase()} could possibly join — <strong>{percentOfSlot}%</strong> —
              and pairs with <strong>{verdict.pairsWith.length}</strong> garments you already own.
            </>
          )}
        </p>

        {verdict.fillsEmptyContexts.length > 0 && (
          <p className="verdict-because">
            It also fills{' '}
            <strong>{verdict.fillsEmptyContexts.map(describeContext).join(', ')}</strong>
            {' '}— {verdict.fillsEmptyContexts.length === 1 ? 'a slot' : 'slots'} you currently have nothing for.
          </p>
        )}

        {verdict.blockedReason && <div className="blocked">blocked by {verdict.blockedReason}</div>}

        {apiKey && (
          <div className="actions">
            <button className="ghost" onClick={() => void narrate()} disabled={narrating}>
              {narrating ? 'Asking the model…' : 'Ask the model to explain this'}
            </button>
            {narration && !narrationIsStale && (
              <span className={`pill ${narration.fabricatedCitations.length === 0 ? 'good' : 'alert'}`}>
                {narration.fabricatedCitations.length === 0
                  ? `${narration.citedIds.length} citations checked`
                  : `${narration.fabricatedCitations.length} fabricated citation(s)`}
              </span>
            )}
          </div>
        )}

        {narrationError && <div className="blocked">{narrationError}</div>}

        {narration && !narrationIsStale && (
          <div className="card" style={{ background: 'var(--ink-900)' }}>
            <p className="verdict-because" style={{ margin: 0 }}>{narration.text}</p>
            {narration.fabricatedCitations.length > 0 && (
              <div className="blocked" style={{ marginTop: 12 }}>
                The model cited outfits that were not in its input:{' '}
                {narration.fabricatedCitations.join(', ')}. The numbers above are unaffected —
                they never came from the model.
              </div>
            )}
          </div>
        )}

        {verdict.sampleOutfits.length > 0 && (
          <details className="disclosure">
            <summary>
              Show {Math.min(verdict.sampleOutfits.length, 6)} of the outfits it unlocks
            </summary>
            <div className="rows" style={{ marginTop: 12 }}>
              {verdict.sampleOutfits.map((outfit) => (
                <div className="row" key={outfit.id}>
                  <span className="outfit-swatches">
                    {outfitItems(outfit).map((i) => <Swatch key={i.id} item={i} size={34} plinth />)}
                  </span>
                  <div className="grow">
                    <div className="sub">
                      {outfitItems(outfit).map((i) => (i.id === candidate.id ? 'the new one' : i.label)).join(' · ')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
