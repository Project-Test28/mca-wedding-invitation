import { growSprig, PETAL, starPath, waxOutline, type Curve, type Sprig } from './geometry';
import { BUTTERFLY_ANTENNAE, BUTTERFLY_BODY, HEART, HEART_GLOSS, WING_LOWER, WING_UPPER } from './shapes';

/** Gradients shared by every ornament. Rendered once, at the top of the document. */
export function OrnamentDefs() {
  return (
    <svg className="svg-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mca-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3DF9C" />
          <stop offset="0.45" stopColor="#D2AC4C" />
          <stop offset="1" stopColor="#A8822E" />
        </linearGradient>
        <linearGradient id="mca-gold-dark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#CDA646" />
          <stop offset="1" stopColor="#8F6C22" />
        </linearGradient>
        <radialGradient id="mca-heart" cx="0.35" cy="0.25" r="0.95">
          <stop offset="0" stopColor="#F2545A" />
          <stop offset="0.45" stopColor="#DE1A21" />
          <stop offset="1" stopColor="#9E0D14" />
        </radialGradient>
        <radialGradient id="mca-wax" cx="0.38" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#E9474D" />
          <stop offset="0.5" stopColor="#C6151C" />
          <stop offset="1" stopColor="#8C0B11" />
        </radialGradient>
      </defs>
    </svg>
  );
}

type Tone = 'light' | 'dark';
const goldFor = (tone: Tone) => (tone === 'light' ? 'url(#mca-gold)' : 'url(#mca-gold-dark)');

function SprigShape({ sprig, tone }: { sprig: Sprig; tone: Tone }) {
  const gold = goldFor(tone);
  return (
    <g fill="none" stroke={gold} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
      <path d={sprig.stem} strokeWidth="1.25" />
      {sprig.leaves.map((leaf, i) => (
        <g key={i}>
          <path d={leaf.outline} fill={gold} fillOpacity={i % 3 === 0 ? 0.26 : 0.1} />
          <path d={leaf.vein} strokeWidth="0.6" strokeOpacity="0.75" />
        </g>
      ))}
      {sprig.buds.map((bud, i) => (
        <circle key={i} cx={bud.x} cy={bud.y} r={bud.r} fill={gold} fillOpacity="0.55" strokeWidth="0.7" />
      ))}
    </g>
  );
}

function Jasmine({
  x,
  y,
  scale = 1,
  turn = 0,
  tone,
}: {
  x: number;
  y: number;
  scale?: number;
  turn?: number;
  tone: Tone;
}) {
  const gold = goldFor(tone);
  const petal = tone === 'light' ? '#FBF7EE' : '#FFFDF7';
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`}>
      {[0, 72, 144, 216, 288].map((angle) => (
        <path
          key={angle}
          d={PETAL}
          transform={`rotate(${angle})`}
          fill={petal}
          fillOpacity={tone === 'light' ? 0.92 : 1}
          stroke={gold}
          strokeWidth="0.9"
        />
      ))}
      <circle r="2" fill={gold} />
    </g>
  );
}

const CORNER: { curve: Curve; pairs: number; length: number; width: number }[] = [
  {
    curve: [
      [30, 26],
      [78, 10],
      [128, 30],
      [188, 18],
    ],
    pairs: 8,
    length: 25,
    width: 10,
  },
  {
    curve: [
      [26, 30],
      [10, 78],
      [30, 128],
      [18, 188],
    ],
    pairs: 8,
    length: 25,
    width: 10,
  },
  {
    curve: [
      [34, 34],
      [56, 52],
      [70, 74],
      [98, 84],
    ],
    pairs: 4,
    length: 19,
    width: 8,
  },
];
const cornerSprigs = CORNER.map(({ curve, ...rest }) => growSprig(curve, rest));

/** Olive and jasmine corner piece, drawn for the top-left; CSS mirrors it for the others. */
export function CornerBotanical({ tone = 'light', className = '' }: { tone?: Tone; className?: string }) {
  return (
    <svg className={`corner ${className}`} viewBox="0 0 210 210" aria-hidden="true" focusable="false">
      {cornerSprigs.map((sprig, i) => (
        <SprigShape key={i} sprig={sprig} tone={tone} />
      ))}
      <Jasmine x={33} y={33} scale={1.25} turn={12} tone={tone} />
      <Jasmine x={62} y={25} scale={0.8} turn={40} tone={tone} />
      <Jasmine x={25} y={62} scale={0.8} turn={-20} tone={tone} />
    </svg>
  );
}

export function Corners({ tone = 'light' }: { tone?: Tone }) {
  return (
    <div className="corners" aria-hidden="true">
      {(['tl', 'tr', 'bl', 'br'] as const).map((place) => (
        <CornerBotanical key={place} tone={tone} className={`corner--${place}`} />
      ))}
    </div>
  );
}

const sideSprig = growSprig(
  [
    [26, 20],
    [52, 11],
    [78, 28],
    [106, 19],
  ],
  { pairs: 5, length: 15, width: 6.4, from: 0.04, budEvery: 2 },
);

function FlourishHalf({ tone }: { tone: Tone }) {
  const line = tone === 'light' ? '#DEBF63' : '#A8822E';
  return (
    <g>
      <SprigShape sprig={sideSprig} tone={tone} />
      <path d="M120 18.5H182M126 21.5H168" stroke={line} strokeWidth="0.9" strokeLinecap="round" />
      <circle cx="187" cy="18.5" r="1.5" fill={line} />
    </g>
  );
}

/** Symmetrical divider: two sprigs and fine double lines around a centre piece. */
export function Flourish({
  center = 'star',
  tone = 'dark',
  className = '',
}: {
  center?: 'star' | 'heart';
  tone?: Tone;
  className?: string;
}) {
  return (
    <svg className={`flourish ${className}`} viewBox="-192 0 384 40" aria-hidden="true" focusable="false">
      <FlourishHalf tone={tone} />
      <g transform="scale(-1 1)">
        <FlourishHalf tone={tone} />
      </g>
      {center === 'heart' ? (
        <g transform="translate(0 20.5) scale(1.32)">
          <path d={HEART} fill="url(#mca-heart)" />
          <path d={HEART_GLOSS} fill="#fff" fillOpacity="0.55" />
        </g>
      ) : (
        <>
          <path d={starPath(0, 20, 8, 3.3)} fill={goldFor(tone)} />
          <circle cx="-15.5" cy="20" r="1.4" fill={goldFor(tone)} />
          <circle cx="15.5" cy="20" r="1.4" fill={goldFor(tone)} />
        </>
      )}
    </svg>
  );
}

const wax = waxOutline(40, 40, 34);

/** Decorative only: red wax with a golden star, no words on it. */
export function WaxSeal({ className = '' }: { className?: string }) {
  return (
    <svg className={`wax-seal ${className}`} viewBox="0 0 80 80" aria-hidden="true" focusable="false">
      <path d={wax} fill="#5E060A" fillOpacity="0.28" transform="translate(1.4 2.6)" />
      <path d={wax} fill="url(#mca-wax)" />
      <path
        d="M13 34C15 21 26 11 40 10"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="40" cy="40" r="23.5" fill="#A80F15" fillOpacity="0.55" stroke="#7C080D" strokeWidth="1.2" />
      <circle cx="40" cy="41" r="23.5" fill="none" stroke="#F2787C" strokeOpacity="0.6" strokeWidth="0.9" />
      <path d={starPath(40, 41, 14, 5.7)} fill="#6B060B" fillOpacity="0.6" transform="translate(0.8 1.4)" />
      <path d={starPath(40, 41, 14, 5.7)} fill="url(#mca-gold)" />
    </svg>
  );
}

export function HeartMark({ className = '' }: { className?: string }) {
  return (
    <svg className={`heart-mark ${className}`} viewBox="-13 -12 26 24" aria-hidden="true" focusable="false">
      <path d={HEART} fill="url(#mca-heart)" />
      <path d={HEART_GLOSS} fill="#fff" fillOpacity="0.55" />
    </svg>
  );
}

export function ButterflyMark({ className = '' }: { className?: string }) {
  const wings = (
    <g fill="url(#mca-gold)" fillOpacity="0.3" stroke="url(#mca-gold-dark)" strokeWidth="1.1" strokeLinejoin="round">
      <path d={WING_LOWER} />
      <path d={WING_UPPER} />
    </g>
  );
  return (
    <svg className={`butterfly-mark ${className}`} viewBox="-36 -31 72 60" aria-hidden="true" focusable="false">
      {wings}
      <g transform="scale(-1 1)">{wings}</g>
      <path d={BUTTERFLY_BODY} fill="#8F6C22" />
      <path d={BUTTERFLY_ANTENNAE} fill="none" stroke="#8F6C22" strokeWidth="0.9" strokeLinecap="round" />
    </svg>
  );
}
