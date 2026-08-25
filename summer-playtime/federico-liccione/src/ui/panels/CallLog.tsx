import { useAppState } from '../../state/store';

/**
 * Every model call, with what it cost.
 *
 * "Runtime AI, done right" in the brief means, at minimum, that the person paying can
 * see what was spent and on what. The prompt and the response are both here in full —
 * an LLM feature you cannot audit is one you have to take on trust.
 */
export function CallLog() {
  const { calls } = useAppState();

  if (calls.length === 0) {
    return <div className="card empty">No model calls this session. Every number on this page was computed locally.</div>;
  }

  const total = calls.reduce((sum, c) => sum + c.costUsd, 0);
  const tokens = calls.reduce((sum, c) => sum + c.inputTokens + c.outputTokens, 0);

  return (
    <>
      <div className="stats" style={{ marginBottom: 12 }}>
        <div className="card stat">
          <div className="value">${total.toFixed(4)}</div>
          <div className="label">spent this session</div>
        </div>
        <div className="card stat">
          <div className="value">{calls.length}</div>
          <div className="label">model calls</div>
        </div>
        <div className="card stat">
          <div className="value">{tokens.toLocaleString('en-GB')}</div>
          <div className="label">tokens</div>
        </div>
      </div>

      <div className="rows">
        {calls.map((call) => (
          <div className="row callrow" key={call.id}>
            <div className="grow">
              <div className="name">{call.kind} · {call.model}</div>
              <div className="meta">
                {call.inputTokens} in · {call.outputTokens} out · {call.latencyMs} ms
                {' · '}{new Date(call.at).toLocaleTimeString('en-GB')}
              </div>
              <details className="disclosure" style={{ marginTop: 8, paddingTop: 8 }}>
                <summary>prompt and response</summary>
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11.5, color: 'var(--text-dim)' }}>
                  {call.prompt}
                </pre>
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11.5, color: 'var(--text)' }}>
                  {call.response}
                </pre>
              </details>
            </div>
            <div className="num">${call.costUsd.toFixed(4)}</div>
          </div>
        ))}
      </div>
    </>
  );
}
