import type { WardrobeReport } from '../../engine/metrics';

/**
 * The four numbers that frame everything else. `combinations considered` is here
 * on purpose: it makes the cost of the answer visible, so "300 outfits" reads as a
 * result rather than an assertion.
 */
export function Stats({ report }: { report: WardrobeReport }) {
  const cells: Array<[string, string]> = [
    [String(report.totalOutfits), 'wearable outfits'],
    [String(report.wearableCount), 'garments in play'],
    [report.efficiency.toFixed(1), 'outfits per garment'],
    [report.combinationsConsidered.toLocaleString('en-GB'), 'combinations checked'],
  ];
  return (
    <div className="stats">
      {cells.map(([value, label]) => (
        <div className="card stat" key={label}>
          <div className="value">{value}</div>
          <div className="label">{label}</div>
        </div>
      ))}
    </div>
  );
}
