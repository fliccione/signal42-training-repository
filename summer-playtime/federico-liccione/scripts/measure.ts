/** Ad-hoc measurement of the seed wardrobe. Numbers quoted in the README come from here. */
import { SEED_WARDROBE } from '../src/engine/seed';
import { analyseWardrobe } from '../src/engine/metrics';
import { analyseGaps, judgeCandidate, makeCandidate } from '../src/engine/gap';

const report = analyseWardrobe(SEED_WARDROBE);
console.log('items:', report.itemCount, '| wearable:', report.wearableCount);
console.log('combinations considered:', report.combinationsConsidered);
console.log('total valid outfits:', report.totalOutfits);
console.log('efficiency:', report.efficiency.toFixed(2));
console.log('\ncoverage matrix:');
for (const [k, v] of Object.entries(report.coverage)) console.log('  ', k.padEnd(22), v);
console.log('\nempty contexts:', report.emptyContexts.join(', ') || '(none)');
console.log('\ndead items:');
for (const d of report.deadItems) console.log('  ', d.item.label, '->', d.blockedBy?.rule, d.blockedBy?.reason);
console.log('\nunderused (< 5% of all outfits):');
for (const u of report.underused) {
  console.log('  ', String(u.outfitCount).padStart(4), `(${(100 * u.outfitCount / report.totalOutfits).toFixed(1)}%)`, u.item.label);
}
console.log('\nload bearing (top 6):');
for (const u of report.loadBearing.slice(0, 6)) console.log('  ', String(u.outfitCount).padStart(4), u.item.label);
console.log('\nleast used wearable (bottom 5):');
for (const u of report.loadBearing.slice(-5)) console.log('  ', String(u.outfitCount).padStart(4), u.item.label);

const t0 = Date.now();
const gaps = analyseGaps(SEED_WARDROBE);
console.log(`\ngap analysis: ${gaps.candidatesEvaluated} candidates in ${Date.now() - t0}ms`);
console.log('unlock thresholds by category:', Object.fromEntries(
  Object.entries(gaps.unlockThresholdByCategory).map(([k, v]) => [k, v.toFixed(3)])));
for (const r of gaps.recommendations) {
  console.log('  +' + String(r.delta).padStart(4) + '/' + String(r.capacity).padEnd(4),
    'sat', r.saturation.toFixed(2), 'score', r.score.toFixed(2), '|', r.candidate.label,
    r.fillsEmptyContexts.length ? `[fills ${r.fillsEmptyContexts.join(',')}]` : '');
}

console.log('\n--- judged candidates ---');
for (const [label, cand] of [
  ['charcoal wool trousers', makeCandidate('bottom', 'grey', 4, 4)],
  ['navy tailored trousers', makeCandidate('bottom', 'navy', 4, 4)],
  ['another pair of white sneakers', makeCandidate('shoes', 'white', 2, 2)],
  ['yellow formal jacket', makeCandidate('outerwear', 'yellow', 5, 1)],
] as const) {
  const v = judgeCandidate(SEED_WARDROBE, cand, { unlockThresholdByCategory: gaps.unlockThresholdByCategory });
  console.log(`${label}: +${v.delta}/${v.capacity} (sat ${v.saturation.toFixed(2)}) | verdict ${v.verdict} | pairs with ${v.pairsWith.length}` +
    (v.blockedReason ? ` | ${v.blockedReason}` : '') +
    (v.fillsEmptyContexts.length ? ` | fills ${v.fillsEmptyContexts.join(',')}` : ''));
}
