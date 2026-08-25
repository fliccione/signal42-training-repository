/**
 * Garment swatches, drawn from attributes.
 *
 * Demo mode needs 24 recognisable garments and zero image assets — no
 * photographs of anything, so nothing personal can ever reach the repo. The
 * silhouette comes from the category, the fill from the dominant colour, and the
 * overlay from the pattern, which means a swatch is a faithful picture of exactly
 * the attributes the engine reasons about. If a swatch looks wrong, the engine is
 * working from wrong data — it doubles as a debugging surface.
 */

import type { Category, Item, Pattern } from '../engine/types';

const SILHOUETTES: Record<Category, string> = {
  top: 'M30 18 L42 11 Q50 20 58 11 L70 18 L82 31 L71 43 L67 37 L67 104 Q50 110 33 104 L33 37 L29 43 L18 31 Z',
  bottom: 'M32 13 L68 13 L73 107 L56 107 L50 58 L44 107 L27 107 Z',
  full_body: 'M34 15 L44 9 Q50 18 56 9 L66 15 L62 41 L79 105 Q50 114 21 105 L38 41 Z',
  outerwear: 'M30 15 L42 9 L50 27 L58 9 L70 15 L81 34 L74 45 L69 38 L69 107 L54 107 L50 31 L46 107 L31 107 L31 38 L26 45 L19 34 Z',
  shoes: 'M17 73 Q21 52 34 52 L45 52 Q51 63 67 69 L83 75 Q88 86 79 91 L26 91 Q15 88 17 73 Z',
  accessory: 'M11 52 L89 52 L89 69 L11 69 Z',
};

function PatternDefs({ id, pattern }: { id: string; pattern: Pattern }) {
  if (pattern === 'solid') return null;
  const stroke = 'rgba(0,0,0,0.32)';
  return (
    <defs>
      {pattern === 'striped' && (
        <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(60)">
          <line x1="0" y1="0" x2="0" y2="8" stroke={stroke} strokeWidth="3.5" />
        </pattern>
      )}
      {pattern === 'checked' && (
        <pattern id={id} width="11" height="11" patternUnits="userSpaceOnUse">
          <path d="M0 0 H11 M0 0 V11" stroke={stroke} strokeWidth="2.5" fill="none" />
        </pattern>
      )}
      {pattern === 'floral' && (
        <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="2.4" fill="rgba(255,255,255,0.45)" />
          <circle cx="11" cy="10" r="1.6" fill="rgba(0,0,0,0.28)" />
        </pattern>
      )}
      {pattern === 'graphic' && (
        <pattern id={id} width="100" height="120" patternUnits="userSpaceOnUse">
          <rect x="36" y="46" width="28" height="20" rx="4" fill="rgba(255,255,255,0.55)" />
        </pattern>
      )}
      {pattern === 'other' && (
        <pattern id={id} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0 H9 M0 0 V9" stroke={stroke} strokeWidth="1.6" fill="none" />
        </pattern>
      )}
    </defs>
  );
}

export function Swatch({
  item, size = 88, plinth = false,
}: { item: Item; size?: number; plinth?: boolean }) {
  const fill = item.colors[0]?.hex ?? '#888888';
  const patternId = `pat-${item.id}-${item.pattern}`;
  const path = SILHOUETTES[item.category];

  const svg = (
    <svg
      viewBox="0 0 100 120"
      width={size}
      height={size * 1.2}
      role="img"
      aria-label={`${item.label}, ${item.category.replace('_', ' ')}`}
    >
      <PatternDefs id={patternId} pattern={item.pattern} />
      <path d={path} fill={fill} stroke="rgba(0,0,0,0.35)" strokeWidth="1.2" />
      {item.pattern !== 'solid' && <path d={path} fill={`url(#${patternId})`} />}
    </svg>
  );

  return plinth ? <span className="plinth">{svg}</span> : svg;
}

/** A compact stack of swatches, used to render an outfit as a single glanceable row. */
export function OutfitSwatches({ items, size = 40 }: { items: Item[]; size?: number }) {
  return (
    <span className="outfit-swatches">
      {items.map((item) => (
        <Swatch key={item.id} item={item} size={size} />
      ))}
    </span>
  );
}
