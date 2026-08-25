import { useState } from 'react';
import { MODEL, PRICING } from '../../llm/client';
import { useAppState, useDispatch } from '../../state/store';

/**
 * The key gate.
 *
 * Stated plainly rather than buried, because a user pasting an API key into a web
 * page deserves to know exactly where it goes: their browser, their localStorage,
 * and requests to api.anthropic.com. Nowhere else. Everything except photo
 * ingestion works without it.
 */
export function ApiKeyGate() {
  const { apiKey } = useAppState();
  const dispatch = useDispatch();
  const [draft, setDraft] = useState('');

  if (apiKey) {
    return (
      <div className="card">
        <div className="actions">
          <span className="badge live"><span className="dot" />key set · {MODEL}</span>
          <span className="note" style={{ color: 'var(--text-dim)', fontSize: 13 }}>
            ${PRICING.inputPerMTok}/M in · ${PRICING.outputPerMTok}/M out
          </span>
          <button className="ghost" onClick={() => dispatch({ type: 'setApiKey', key: null })}>
            Forget the key
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <p className="prose" style={{ marginTop: 0 }}>
        Reading garments from photographs needs an Anthropic API key. It is kept in this
        browser&apos;s <code>localStorage</code> and sent only to <code>api.anthropic.com</code>.
        It is never committed to the repository, and every other feature on this page works
        without it.
      </p>
      <label className="field">
        <span>Anthropic API key</span>
        <input
          type="password"
          value={draft}
          placeholder="sk-ant-…"
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) dispatch({ type: 'setApiKey', key: draft.trim() }); }}
        />
      </label>
      <div className="actions">
        <button
          className="action"
          disabled={!draft.trim()}
          onClick={() => dispatch({ type: 'setApiKey', key: draft.trim() })}
        >
          Use this key
        </button>
      </div>
    </div>
  );
}
