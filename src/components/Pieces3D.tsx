// Original "toy" chess pieces with a 3D look: round bodies are shaded like cylinders,
// heads and balls like spheres, each with a little shine and a shadow under the base.
// White = warm ivory, Black = glossy charcoal-plum (stands out on the blue squares).
import type { CSSProperties, JSX } from 'react';

type Side = 'w' | 'b';
const PAL = {
  w: { light: '#fffdf6', mid: '#f3e2c2', dark: '#c49a62', line: '#6b4e2c' },
  b: { light: '#7a6f8f', mid: '#3a3149', dark: '#120e1a', line: '#06040a' },
};

/** Gradients for one colour. Ids are shared by every piece of that colour (identical definitions). */
function Defs({ s }: { s: Side }) {
  const p = PAL[s];
  return (
    <defs>
      <linearGradient id={`p3-${s}-cyl`} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor={p.mid} /><stop offset="0.32" stopColor={p.light} /><stop offset="0.62" stopColor={p.mid} /><stop offset="1" stopColor={p.dark} />
      </linearGradient>
      <radialGradient id={`p3-${s}-sph`} cx="0.36" cy="0.3" r="0.75">
        <stop offset="0" stopColor={p.light} /><stop offset="0.55" stopColor={p.mid} /><stop offset="1" stopColor={p.dark} />
      </radialGradient>
      <linearGradient id={`p3-${s}-top`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={p.light} /><stop offset="1" stopColor={p.mid} />
      </linearGradient>
    </defs>
  );
}

function Base({ s }: { s: Side }) {
  const p = PAL[s];
  return (
    <g>
      <ellipse cx="50" cy="91" rx="31" ry="5" fill="rgb(0 0 0 / 0.28)" />
      <path d="M19 80 Q19 76 24 76 L76 76 Q81 76 81 80 L81 84 Q81 89 76 89 L24 89 Q19 89 19 84 Z" fill={`url(#p3-${s}-cyl)`} stroke={p.line} strokeWidth="2.5" />
      <ellipse cx="50" cy="77" rx="29" ry="3.5" fill={`url(#p3-${s}-top)`} stroke={p.line} strokeWidth="2" />
    </g>
  );
}

const shine = (cx: number, cy: number, rx = 4, ry = 2.6) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="white" opacity="0.75" transform={`rotate(-30 ${cx} ${cy})`} />;

function shapes(type: string, s: Side): JSX.Element {
  const p = PAL[s];
  const cyl = `url(#p3-${s}-cyl)`, sph = `url(#p3-${s}-sph)`;
  const st = { stroke: p.line, strokeWidth: 2.5, strokeLinejoin: 'round' as const };
  switch (type) {
    case 'P':
      return (<g>
        <path d="M35 77 C39 63 44 57 44 51 L56 51 C56 57 61 63 65 77 Z" fill={cyl} {...st} />
        <ellipse cx="50" cy="51" rx="13.5" ry="4.5" fill={cyl} {...st} />
        <circle cx="50" cy="36" r="12.5" fill={sph} {...st} />
        {shine(45, 31)}
      </g>);
    case 'R':
      return (<g>
        <path d="M31 77 L35 45 L65 45 L69 77 Z" fill={cyl} {...st} />
        <path d="M28 46 L28 21 L37 21 L37 28 L45 28 L45 21 L55 21 L55 28 L63 28 L63 21 L72 21 L72 46 Z" fill={cyl} {...st} />
        <path d="M30 37 L70 37" stroke={p.line} strokeWidth="1.6" opacity="0.5" />
        {shine(34, 30, 2.4, 5)}
      </g>);
    case 'B':
      return (<g>
        <path d="M35 77 C39 65 44 60 45 56 L55 56 C56 60 61 65 65 77 Z" fill={cyl} {...st} />
        <ellipse cx="50" cy="56" rx="13" ry="4" fill={cyl} {...st} />
        <path d="M50 17 C63 27 65 41 58 53 L42 53 C35 41 37 27 50 17 Z" fill={sph} {...st} />
        <path d="M55 28 L46 40" stroke={p.line} strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="14" r="4.5" fill={sph} {...st} />
        {shine(44, 32, 3, 5)}
      </g>);
    case 'N':
      return (<g>
        <path d="M30 77 L70 77 L68 64 C66 53 69 43 64 33 C60 24 52 17 45 15 L43 8 L36 15 C29 20 23 28 19 38 C17 44 19 49 24 50 C28 51 32 47 37 45 C38 48 36 53 32 59 C28 65 28 71 30 77 Z" fill={`url(#p3-${s}-sph)`} {...st} />
        <path d="M58 22 C65 31 67 42 66 56" stroke={p.line} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.6" />
        <circle cx="36" cy="27" r="2.8" fill={p.line} />
        <circle cx="35.2" cy="26.2" r="0.9" fill="white" />
        <circle cx="24" cy="44" r="1.6" fill={p.line} />
        {shine(42, 22, 3, 4.5)}
      </g>);
    case 'Q':
      return (<g>
        <path d="M33 77 C38 63 42 56 43 49 L57 49 C58 56 62 63 67 77 Z" fill={cyl} {...st} />
        <ellipse cx="50" cy="49" rx="15" ry="4.5" fill={cyl} {...st} />
        <path d="M35 45 L29 23 L40 34 L44 17 L50 31 L56 17 L60 34 L71 23 L65 45 Z" fill={cyl} {...st} />
        {[[29, 21], [44, 15], [56, 15], [71, 21]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.8" fill={sph} {...st} strokeWidth={2} />)}
        {shine(39, 40, 2.4, 4)}
      </g>);
    default: // K
      return (<g>
        <path d="M33 77 C38 63 42 56 43 49 L57 49 C58 56 62 63 67 77 Z" fill={cyl} {...st} />
        <ellipse cx="50" cy="49" rx="15" ry="4.5" fill={cyl} {...st} />
        <path d="M35 46 C33 33 41 26 50 26 C59 26 67 33 65 46 Z" fill={sph} {...st} />
        <rect x="46.5" y="7" width="7" height="20" rx="2" fill={cyl} {...st} strokeWidth={2} />
        <rect x="40" y="12" width="20" height="7" rx="2" fill={cyl} {...st} strokeWidth={2} />
        {shine(42, 33, 3.5, 2.6)}
      </g>);
  }
}

function piece(code: string) {
  const s = code[0] as Side, type = code[1];
  return (props?: { svgStyle?: CSSProperties }) => (
    <svg viewBox="0 0 100 100" width="100%" height="100%" style={props?.svgStyle} aria-hidden="true">
      <Defs s={s} />
      <Base s={s} />
      {shapes(type, s)}
    </svg>
  );
}

export const pieces3D = Object.fromEntries(
  ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'].map((c) => [c, piece(c)]),
);
