import { useRef, useState } from 'react';
import { explainError, makeClient } from '../../llm/client';
import { readGarment, readImageFile } from '../../llm/vision';
import type { VisionDraft } from '../../llm/vision';
import { useAppState, useDispatch } from '../../state/store';
import type { Category, Formality, Item, Pattern, Warmth } from '../../engine/types';
import { CATEGORY_LABEL, FORMALITY_SCALE, WARMTH_SCALE } from '../labels';
import { Swatch } from '../Swatch';

const CATEGORIES: Category[] = ['top', 'bottom', 'full_body', 'outerwear', 'shoes', 'accessory'];
const PATTERNS: Pattern[] = ['solid', 'striped', 'checked', 'floral', 'graphic', 'other'];
const MAX_PHOTOS = 10;

/**
 * A draft, not a result.
 *
 * The model's reading of each photo lands here as an editable draft with its
 * confidence on show. Nothing reaches the engine until the user confirms it — which
 * is the whole architectural claim (SPEC.md §4) made operational: the AI perceives,
 * the person confirms, the engine judges.
 */
function DraftCard({
  draft, onChange, onAccept, onDiscard,
}: {
  draft: VisionDraft;
  onChange: (item: Item) => void;
  onAccept: () => void;
  onDiscard: () => void;
}) {
  const { item, raw, usage, warnings } = draft;
  const confidence = Math.round((item.confidence ?? 0) * 100);

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <Swatch item={item} size={76} plinth />
        <div style={{ flex: 1, minWidth: 240 }}>
          <div className="actions" style={{ marginBottom: 10 }}>
            <span className={`pill ${confidence >= 70 ? 'good' : 'alert'}`}>
              {confidence}% confident
            </span>
            <span className="pill">{usage.inputTokens + usage.outputTokens} tokens</span>
            <span className="pill">${usage.costUsd.toFixed(4)}</span>
            <span className="pill">{usage.latencyMs} ms</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
            <label className="field" style={{ margin: 0 }}>
              <span>Name</span>
              <input type="text" value={item.label} onChange={(e) => onChange({ ...item, label: e.target.value })} />
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span>Slot</span>
              <select value={item.category} onChange={(e) => onChange({ ...item, category: e.target.value as Category })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span>Pattern</span>
              <select value={item.pattern} onChange={(e) => onChange({ ...item, pattern: e.target.value as Pattern })}>
                {PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span>Formality</span>
              <select
                value={item.formality}
                onChange={(e) => onChange({ ...item, formality: Number(e.target.value) as Formality })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} · {FORMALITY_SCALE[n as Formality]}</option>
                ))}
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span>Warmth</span>
              <select
                value={item.warmth}
                onChange={(e) => onChange({ ...item, warmth: Number(e.target.value) as Warmth })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} · {WARMTH_SCALE[n as Warmth]}</option>
                ))}
              </select>
            </label>
          </div>

          {warnings.length > 0 && (
            <div className="blocked" style={{ marginTop: 12 }}>
              {warnings.map((w) => <div key={w}>{w}</div>)}
            </div>
          )}

          <details className="disclosure">
            <summary>What the model actually returned</summary>
            <pre style={{ fontSize: 12, color: 'var(--text-dim)', overflowX: 'auto' }}>
              {JSON.stringify(raw, null, 2)}
            </pre>
          </details>

          <div className="actions" style={{ marginTop: 14 }}>
            <button className="action" onClick={onAccept}>Add to wardrobe</button>
            <button className="ghost" onClick={onDiscard}>Discard</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PhotoIngest() {
  const { apiKey, items } = useAppState();
  const dispatch = useDispatch();
  const fileInput = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<VisionDraft[]>([]);
  const [busy, setBusy] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);

  const nextVisionId = (offset: number) => {
    const used = new Set([...items, ...drafts.map((d) => d.item)].map((i) => i.id));
    let n = 1 + offset;
    while (used.has(`v${n}`)) n++;
    return `v${n}`;
  };

  const ingest = async (files: FileList) => {
    if (!apiKey) return;
    const chosen = [...files].slice(0, MAX_PHOTOS);
    if (files.length > MAX_PHOTOS) {
      setErrors((e) => [...e, `Only the first ${MAX_PHOTOS} photos were read.`]);
    }
    const client = makeClient(apiKey);
    setBusy(chosen.length);

    // Sequential on purpose: a wardrobe upload is not latency-critical, and one
    // request at a time keeps the cost meter legible and avoids a rate-limit burst.
    for (const [index, file] of chosen.entries()) {
      try {
        const image = await readImageFile(file);
        const draft = await readGarment(client, image, nextVisionId(index));
        setDrafts((current) => [...current, draft]);
        dispatch({
          type: 'logCall',
          call: {
            id: `${draft.item.id}-vision`,
            kind: 'vision',
            model: 'claude-opus-5',
            inputTokens: draft.usage.inputTokens,
            outputTokens: draft.usage.outputTokens,
            costUsd: draft.usage.costUsd,
            latencyMs: draft.usage.latencyMs,
            prompt: `[image] ${file.name}`,
            response: JSON.stringify(draft.raw),
            at: new Date().toISOString(),
          },
        });
      } catch (error) {
        setErrors((current) => [...current, `${file.name}: ${explainError(error)}`]);
      } finally {
        setBusy((n) => n - 1);
      }
    }
    if (fileInput.current) fileInput.current.value = '';
  };

  if (!apiKey) return null;

  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <p className="prose" style={{ marginTop: 0 }}>
          Photograph each garment flat, one per shot. The model reads the attributes; you
          confirm or correct them. Nothing reaches the engine until you press add — and the
          photos themselves are never uploaded anywhere but the API call that reads them.
        </p>
        <div className="actions">
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => { if (e.target.files) void ingest(e.target.files); }}
          />
          <button className="action" disabled={busy > 0} onClick={() => fileInput.current?.click()}>
            {busy > 0 ? `Reading ${busy} photo${busy === 1 ? '' : 's'}…` : 'Choose photos'}
          </button>
          {errors.length > 0 && (
            <button className="ghost" onClick={() => setErrors([])}>Clear errors</button>
          )}
        </div>
        {errors.length > 0 && (
          <div className="blocked" style={{ marginTop: 12 }}>
            {errors.map((e) => <div key={e}>{e}</div>)}
          </div>
        )}
      </div>

      {drafts.map((draft, index) => (
        <DraftCard
          key={draft.item.id}
          draft={draft}
          onChange={(item) => setDrafts((current) =>
            current.map((d, i) => (i === index ? { ...d, item } : d)))}
          onAccept={() => {
            dispatch({ type: 'addItems', items: [draft.item] });
            setDrafts((current) => current.filter((_, i) => i !== index));
          }}
          onDiscard={() => setDrafts((current) => current.filter((_, i) => i !== index))}
        />
      ))}
    </>
  );
}
