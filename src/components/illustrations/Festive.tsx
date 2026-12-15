import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { useAway, useOnScreen, useReducedMotion } from '../../lib/hooks';
import { Logo } from '../ui/Logo';
import { HEART, HEART_GLOSS, RIBBON, SPARKLE } from './shapes';

const COLOURS = ['green', 'red', 'gold'] as const;
type Colour = (typeof COLOURS)[number];

const FLAGS = 5;
/** Enough for a wide screen; CSS shows two, four or six of them. */
const SWAGS = 6;
/** How far the string hangs down, as a share of its length. */
const SAG = 0.085;

/** Places one flag on the string. The string is the parabola y = 4 * SAG * t * (1 - t). */
const hang = (index: number) => {
  const t = (index + 0.5) / FLAGS;
  return {
    '--x': `${(t * 100).toFixed(2)}%`,
    '--y': `${(400 * SAG * t * (1 - t)).toFixed(2)}`,
    '--lean': `${((Math.atan(4 * SAG * (1 - 2 * t)) * 180) / Math.PI).toFixed(2)}deg`,
  } as CSSProperties;
};

/** Small flags on a golden string across the top of the invitation. They rest when they are off the screen. */
export function Bunting() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useOnScreen(box);
  return (
    <div ref={box} className="bunting" data-seen={seen || undefined} aria-hidden="true">
      {Array.from({ length: SWAGS }, (_, swag) => (
        <div key={swag} className="bunting__swag">
          {Array.from({ length: FLAGS }, (_, flag) => (
            <i
              key={flag}
              className={`flag flag--${COLOURS[(swag * FLAGS + flag) % COLOURS.length]}`}
              style={hang(flag)}
            />
          ))}
          <svg viewBox="0 0 200 48" focusable="false">
            <path d={`M0 1Q100 ${1 + 400 * SAG} 200 1`} fill="none" stroke="url(#mca-gold-dark)" strokeWidth="1.5" />
            <circle cx="200" cy="2.6" r="2.6" fill="url(#mca-gold-dark)" />
            <circle cx="0" cy="2.6" r="2.6" fill="url(#mca-gold-dark)" />
          </svg>
        </div>
      ))}
    </div>
  );
}

type Kind = 'heart' | 'paper' | 'ribbon' | 'spark';

/** Nothing round and small here: next to Arabic letters it would read as one of their dots. */
const drawings: Record<Kind, ReactElement> = {
  heart: (
    <svg viewBox="-13 -12 26 24" focusable="false">
      <path d={HEART} fill="currentColor" />
      <path d={HEART_GLOSS} fill="#fff" fillOpacity="0.6" />
    </svg>
  ),
  paper: (
    <svg viewBox="0 0 10 14" focusable="false">
      <rect width="10" height="14" rx="1.6" fill="currentColor" />
      <path d="M0 9L10 4V12.4A1.6 1.6 0 0 1 8.4 14H1.6A1.6 1.6 0 0 1 0 12.4Z" fill="#000" fillOpacity="0.12" />
    </svg>
  ),
  ribbon: (
    <svg viewBox="0 0 14 34" focusable="false">
      <path d={RIBBON} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  ),
  spark: (
    <svg viewBox="-10 -10 20 20" focusable="false">
      <path d={SPARKLE} fill="currentColor" />
    </svg>
  ),
};

/**
 * Kind, colour, seconds of one fall, and how many of them have passed at the start.
 * In order of importance: a phone shows the first 13, a wide screen all 23, and both the logo. Places: festive.css.
 */
const PIECES: [Kind, Colour, number, number][] = [
  ['heart', 'red', 25, 3],
  ['paper', 'green', 21, 9],
  ['spark', 'gold', 29, 17],
  ['ribbon', 'red', 27, 22],
  ['heart', 'gold', 31, 15],
  ['paper', 'red', 22, 14],
  ['ribbon', 'green', 26, 8],
  ['spark', 'gold', 24, 2],
  ['heart', 'red', 28, 6],
  ['spark', 'gold', 30, 27],
  ['paper', 'gold', 23, 19],
  ['ribbon', 'green', 26, 12],
  ['ribbon', 'gold', 32, 20],
  ['paper', 'green', 20, 1],
  ['heart', 'red', 30, 11],
  ['spark', 'gold', 33, 25],
  ['ribbon', 'green', 24, 18],
  ['paper', 'red', 27, 10],
  ['heart', 'red', 21, 16],
  ['heart', 'gold', 34, 30],
  ['paper', 'gold', 22, 13],
  ['spark', 'gold', 31, 7],
  ['ribbon', 'red', 28, 21],
];
/** The real logo falls once in a while: during the first part of a long round, the rest of which it stays away. */
const LOGO = { seconds: 66, passed: 2, share: 0.38 };

/** How far each kind turns. Confetti tumbles around a slanted axis, like paper. */
const TURN: Record<Kind | 'logo', string> = {
  heart: 'rotate(16deg)',
  ribbon: 'rotate(26deg)',
  spark: 'rotate(40deg)',
  paper: 'rotate3d(1, 0.4, 0.5, 62deg)',
  logo: 'rotate(9deg)',
};

const STEPS = 24;
/**
 * The way down with three gentle waves to the sides, in eight straight steps each.
 * One animation with plain numbers for each piece: every further animation, and every var() inside one, costs the
 * processor time in every frame, also while the guest scrolls.
 */
function flight(kind: Kind | 'logo', opacity: number, side: number, share = 1): Keyframe[] {
  const frames = Array.from({ length: STEPS + 1 }, (_, i): Keyframe => {
    const part = i / STEPS;
    const wave = Math.sin(part * 3 * 2 * Math.PI);
    const turn = TURN[kind].replace(/([\d.]+)deg/, (_all, angle: string) => `${(Number(angle) * wave).toFixed(2)}deg`);
    const down = `calc(${(part * 100).toFixed(2)}vh - ${((1 - part) * 40).toFixed(1)}px)`;
    const frame: Keyframe = {
      offset: part * share,
      transform: `translate3d(${(side * 13 * wave).toFixed(2)}px, ${down}, 0) ${turn}`,
    };
    if (i === 0 || i === STEPS) frame.opacity = 0;
    if (i === 2 || i === STEPS - 3) frame.opacity = opacity;
    return frame;
  });
  return share < 1 ? [...frames, { ...frames[STEPS], offset: 1 }] : frames;
}

/**
 * Hearts, confetti, ribbons and golden sparks falling slowly. The browser moves them by itself, with transforms only.
 * `light`: a few pale pieces at the sides, for the opening screen. `resting`: they stop where they are.
 */
export function Falling({ light = false, resting = false }: { light?: boolean; resting?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const flights = useRef<Animation[]>([]);
  const reduced = useReducedMotion();
  const still = useAway() || resting;

  useEffect(() => {
    if (reduced || !box.current) return; // festive.css lays out a few still pieces instead
    const shown = [...box.current.children].filter((piece) => getComputedStyle(piece).display !== 'none');
    flights.current = shown.map((piece, i) => {
      const row = piece.matches('.piece--logo') ? null : PIECES[i];
      const [kind, , seconds, passed] = row ?? (['logo', '', LOGO.seconds, LOGO.passed] as const);
      const frames = flight(kind, light ? 0.5 : row ? 0.78 : 0.9, i % 2 ? -1 : 1, row ? 1 : LOGO.share);
      return piece.animate(frames, { duration: seconds * 1000, delay: passed * -1000, iterations: Infinity });
    });
    return () => flights.current.forEach((animation) => animation.cancel());
  }, [reduced, light]);

  useEffect(() => {
    flights.current.forEach((animation) => (still ? animation.pause() : animation.play()));
  }, [still, reduced]);

  return (
    <div ref={box} className={`falling ${light ? 'falling--light' : ''}`} aria-hidden="true">
      {(light ? PIECES.slice(0, 6) : PIECES).map(([kind, colour], i) => (
        <i key={i} className={`piece piece--${kind} piece--${colour}`}>
          {drawings[kind]}
        </i>
      ))}
      {!light && (
        <i className="piece piece--logo">
          <Logo sizes="22px" eager />
        </i>
      )}
    </div>
  );
}
