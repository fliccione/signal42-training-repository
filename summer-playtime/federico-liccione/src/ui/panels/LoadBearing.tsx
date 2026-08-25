import type { WardrobeReport } from '../../engine/metrics';
import { Swatch } from '../Swatch';

/**
 * The garments quietly holding the wardrobe together — the ones whose loss would
 * cost the most outfits. In practice these are almost always cheap neutrals, which
 * is the most useful thing this app has to say about how to spend money.
 */
export function LoadBearing({ report, limit = 6 }: { report: WardrobeReport; limit?: number }) {
  const top = report.loadBearing.slice(0, limit);
  const peak = top[0]?.outfitCount ?? 1;

  return (
    <div className="rows">
      {top.map((usage) => (
        <div className="row" key={usage.item.id}>
          <Swatch item={usage.item} size={44} plinth />
          <div className="grow">
            <div className="name">{usage.item.label}</div>
            <div className="sub">
              losing it would cost {usage.outfitCount} outfits
              {' '}({Math.round((100 * usage.outfitCount) / report.totalOutfits)}% of everything you can wear)
            </div>
            <div className="bar"><i style={{ width: `${(100 * usage.outfitCount) / peak}%` }} /></div>
          </div>
          <div className="num">{usage.outfitCount}</div>
        </div>
      ))}
    </div>
  );
}
