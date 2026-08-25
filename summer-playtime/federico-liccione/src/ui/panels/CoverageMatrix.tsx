import { OCCASIONS, SEASONS, contextKey } from '../../engine/contexts';
import type { WardrobeReport } from '../../engine/metrics';

/**
 * Coverage as a heatmap. The zeroes are the product: a wardrobe with 300 outfits
 * and nothing at all to wear to a formal event in summer is the finding a user
 * cannot reach by looking at a rail of clothes.
 */
export function CoverageMatrix({ report }: { report: WardrobeReport }) {
  const peak = Math.max(1, ...Object.values(report.coverage));

  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <table className="matrix tabular">
        <thead>
          <tr>
            <th />
            {SEASONS.map((season) => <th key={season.id}>{season.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {OCCASIONS.map((occasion) => (
            <tr key={occasion.id}>
              <th className="rowhead">{occasion.label}</th>
              {SEASONS.map((season) => {
                const count = report.coverage[contextKey(occasion.id, season.id)] ?? 0;
                // Square-root scaling: linear shading hides everything below the peak.
                const intensity = count === 0 ? 0 : Math.sqrt(count / peak);
                return (
                  <td
                    key={season.id}
                    className={count === 0 ? 'zero' : undefined}
                    style={count === 0 ? undefined : {
                      background: `rgba(216, 161, 60, ${(0.06 + intensity * 0.42).toFixed(3)})`,
                    }}
                    title={`${occasion.label} · ${season.label}: ${count} outfits`}
                  >
                    {count}
                    <span className="share">
                      {count === 0 ? 'nothing to wear' : `${Math.round((100 * count) / report.totalOutfits)}%`}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
