import { UNDERUSED_SHARE } from '../../engine/metrics';
import type { WardrobeReport } from '../../engine/metrics';
import { Swatch } from '../Swatch';

/**
 * Dead capital.
 *
 * The pitch for this product assumed wardrobes are full of garments that pair with
 * nothing. Measured against a coherent 24-garment wardrobe, that turned out to be
 * false — there were zero. Dead capital is real but it is a *long tail*, not a set
 * of orphans, so that is what this reports. The zero case is still handled, because
 * it does happen; it just is not the common one. (See REVIEW.md.)
 */
export function DeadCapital({ report }: { report: WardrobeReport }) {
  const cutoff = Math.round(report.totalOutfits * UNDERUSED_SHARE);

  return (
    <>
      {report.deadItems.length > 0 && (
        <div className="rows" style={{ marginBottom: 12 }}>
          {report.deadItems.map(({ item, blockedBy }) => (
            <div className="row" key={item.id}>
              <Swatch item={item} size={44} plinth />
              <div className="grow">
                <div className="name">{item.label}</div>
                <div className="sub">
                  in <strong>no</strong> valid outfit
                  {blockedBy && <> · mostly blocked by {blockedBy.rule}: {blockedBy.reason}</>}
                </div>
              </div>
              <span className="pill alert">dead</span>
            </div>
          ))}
        </div>
      )}

      {report.underused.length === 0 ? (
        <div className="card empty">
          No garment falls below {cutoff} outfits — this wardrobe has no dead capital.
        </div>
      ) : (
        <div className="rows">
          {report.underused.map((usage) => (
            <div className="row" key={usage.item.id}>
              <Swatch item={usage.item} size={44} plinth />
              <div className="grow">
                <div className="name">{usage.item.label}</div>
                <div className="sub">
                  appears in {usage.outfitCount} of {report.totalOutfits} outfits
                  {' '}({((100 * usage.outfitCount) / report.totalOutfits).toFixed(1)}%)
                </div>
              </div>
              <div className="num">{usage.outfitCount}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
