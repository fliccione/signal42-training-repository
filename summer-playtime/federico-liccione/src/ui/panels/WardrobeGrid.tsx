import { useState } from 'react';
import { makeColor } from '../../engine/color';
import { FAMILY_SWATCHES } from '../../engine/gap';
import type { WardrobeReport } from '../../engine/metrics';
import { useAppState, useDispatch } from '../../state/store';
import type { Category, ColorFamily, Formality, Item, Pattern, Warmth } from '../../engine/types';
import { CATEGORY_LABEL, FORMALITY_SCALE, WARMTH_SCALE } from '../labels';
import { Swatch } from '../Swatch';

const CATEGORIES: Category[] = ['top', 'bottom', 'full_body', 'outerwear', 'shoes', 'accessory'];
const FAMILIES = Object.keys(FAMILY_SWATCHES) as ColorFamily[];
const PATTERNS: Pattern[] = ['solid', 'striped', 'checked', 'floral', 'graphic', 'other'];

/** Ids are content-free and locally unique; no clock or RNG, to keep replays honest. */
function nextId(existing: readonly Item[]): string {
  const used = new Set(existing.map((i) => i.id));
  for (let n = 1; ; n++) if (!used.has(`m${n}`)) return `m${n}`;
}

function AddGarment() {
  const { items } = useAppState();
  const dispatch = useDispatch();
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<Category>('top');
  const [family, setFamily] = useState<ColorFamily>('navy');
  const [pattern, setPattern] = useState<Pattern>('solid');
  const [formality, setFormality] = useState<Formality>(2);
  const [warmth, setWarmth] = useState<Warmth>(2);

  const submit = () => {
    const trimmed = label.trim();
    if (!trimmed) return;
    dispatch({
      type: 'addItems',
      items: [{
        id: nextId(items),
        label: trimmed,
        category,
        colors: [makeColor(FAMILY_SWATCHES[family])],
        pattern,
        formality,
        warmth,
        source: 'manual',
      }],
    });
    setLabel('');
  };

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <label className="field" style={{ margin: 0 }}>
          <span>Name it</span>
          <input
            type="text"
            value={label}
            placeholder="grey wool blazer"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          />
        </label>
        <label className="field" style={{ margin: 0 }}>
          <span>Slot</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>
        <label className="field" style={{ margin: 0 }}>
          <span>Colour</span>
          <select value={family} onChange={(e) => setFamily(e.target.value as ColorFamily)}>
            {FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label className="field" style={{ margin: 0 }}>
          <span>Pattern</span>
          <select value={pattern} onChange={(e) => setPattern(e.target.value as Pattern)}>
            {PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="field" style={{ margin: 0 }}>
          <span>Formality — {FORMALITY_SCALE[formality]}</span>
          <select value={formality} onChange={(e) => setFormality(Number(e.target.value) as Formality)}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} · {FORMALITY_SCALE[n as Formality]}</option>)}
          </select>
        </label>
        <label className="field" style={{ margin: 0 }}>
          <span>Warmth — {WARMTH_SCALE[warmth]}</span>
          <select value={warmth} onChange={(e) => setWarmth(Number(e.target.value) as Warmth)}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} · {WARMTH_SCALE[n as Warmth]}</option>)}
          </select>
        </label>
      </div>
      <div className="actions" style={{ marginTop: 14 }}>
        <button className="action" onClick={submit} disabled={!label.trim()}>Add to wardrobe</button>
      </div>
    </div>
  );
}

export function WardrobeGrid({ report }: { report: WardrobeReport }) {
  const { items } = useAppState();
  const dispatch = useDispatch();
  const usageById = new Map(report.usage.map((u) => [u.item.id, u.outfitCount]));

  return (
    <>
      {items.length === 0 ? (
        <div className="card empty">
          The wardrobe is empty. Add a garment below, or reload the demo wardrobe from the header.
        </div>
      ) : (
        <div className="grid">
          {items.map((item) => {
            const count = usageById.get(item.id);
            return (
              <div className={`garment${count === 0 ? ' is-dead' : ''}`} key={item.id}>
                <button
                  className="kill"
                  title={`Remove ${item.label}`}
                  aria-label={`Remove ${item.label}`}
                  onClick={() => dispatch({ type: 'removeItem', id: item.id })}
                >
                  ×
                </button>
                <Swatch item={item} size={62} plinth />
                <div className="label">{item.label}</div>
                <div className="attrs">f{item.formality} · w{item.warmth} · {item.colors[0]?.family}</div>
                <div className="usage">
                  {count === undefined
                    ? 'not counted'
                    : count === 0 ? 'in no outfit' : `in ${count} outfits`}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <AddGarment />
    </>
  );
}
