import type { GapAnalysis } from '../../engine/gap';
import { describeContext } from '../labels';
import { Swatch } from '../Swatch';

/**
 * The shopping list, one garment per slot.
 *
 * Ranked on the slot-normalised score rather than raw delta. That distinction is
 * the difference between a useful list and five shades of the same pair of shoes —
 * so the raw delta is still shown, and it is deliberately *not* the sort order.
 */
export function BestBuys({ gaps }: { gaps: GapAnalysis }) {
  if (gaps.recommendations.length === 0) {
    return <div className="card empty">Nothing to recommend — no candidate garment adds an outfit.</div>;
  }

  const peak = Math.max(...gaps.recommendations.map((r) => r.saturation));
  const families = new Set(gaps.recommendations.map((r) => r.candidate.colors[0]?.family));
  const allNeutral = gaps.recommendations.every((r) => r.candidate.colors[0]?.isNeutral);

  return (
    <>
      {allNeutral && families.size <= 2 && (
        <p className="prose" style={{ marginTop: 0, marginBottom: 14 }}>
          Every slot wants a neutral, and that is not a glitch in the ranking: under R6 a
          neutral pairs with everything, so it joins outfits a saturated colour is locked out
          of. The advice a combinatorial reading of a wardrobe keeps arriving at is the least
          exciting one — buy the boring thing.
        </p>
      )}
      <div className="rows">
        {gaps.recommendations.map((rec) => (
          <div className="row" key={rec.candidate.id}>
          <Swatch item={rec.candidate} size={44} plinth />
          <div className="grow">
            <div className="name">{rec.candidate.label}</div>
            <div className="sub">
              fits {rec.delta} of {rec.capacity} possible · {Math.round(100 * rec.saturation)}% of the slot
              {rec.fillsEmptyContexts.length > 0 && (
                <> · <span className="pill good">fills {rec.fillsEmptyContexts.map(describeContext).join(', ')}</span></>
              )}
            </div>
            <div className="bar"><i style={{ width: `${Math.max(4, (100 * rec.saturation) / peak)}%` }} /></div>
          </div>
          <div className="num">+{rec.delta}</div>
        </div>
        ))}
      </div>
    </>
  );
}
