import { CONTEXT_KEYS } from '../../engine/contexts';
import { useAppState, useDispatch } from '../../state/store';
import { describeContext } from '../labels';

/**
 * Context priorities.
 *
 * Without these, ranking is implicitly a claim that the user dresses equally often
 * for all twelve contexts, which nobody does. Setting a context to zero removes it
 * from scoring entirely, and the recommendations visibly change — which is the
 * honest way to expose that the ranking rests on an assumption.
 */
export function Priorities() {
  const { weights } = useAppState();
  const dispatch = useDispatch();

  return (
    <div className="card">
      <div className="weights">
        {CONTEXT_KEYS.map((key) => (
          <label className={`weight-row${(weights[key] ?? 0) === 0 ? ' is-off' : ''}`} key={key}>
            <span className="key">{describeContext(key)}</span>
            <input
              type="range"
              min={0}
              max={3}
              step={1}
              value={weights[key] ?? 0}
              onChange={(e) => dispatch({ type: 'setWeight', key, value: Number(e.target.value) })}
            />
            <span className="w tabular">{weights[key] ?? 0}</span>
          </label>
        ))}
      </div>
      <div className="actions" style={{ marginTop: 16 }}>
        <button className="ghost" onClick={() => dispatch({ type: 'resetWeights' })}>
          Reset to equal weighting
        </button>
      </div>
    </div>
  );
}
