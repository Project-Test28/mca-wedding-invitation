import { useEffect, useRef, useState } from 'react';
import { wedding } from '../../config/wedding';
import { useMediaQuery, useReady, useReducedMotion } from '../../lib/hooks';
import { whenIdle } from '../../lib/idle';
import { Falling } from '../illustrations/Festive';
import { Corners, HeartMark } from '../illustrations/Ornaments';
import { Logo } from '../ui/Logo';
import { Rails } from '../ui/Rails';
import { startBurst } from './burst-engine';
import { buildAtlas, shatter, type Atlas, type Shard } from './sprites';

type Stage = 'idle' | 'pressed' | 'shattered' | 'fading';

interface Props {
  /** The page may become visible underneath (it stays clipped until onReveal says otherwise). */
  onOpening: () => void;
  onReveal: (clipPath: string | null) => void;
  onOpened: () => void;
  /** The last heart has faded, a moment after onOpened. */
  onSettled: () => void;
}

const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

/** Positions are fixed so the dust never reshuffles between renders. */
const DUST = [8, 19, 27, 36, 44, 53, 61, 68, 77, 85, 91, 14];

export function SplashScreen({ onOpening, onReveal, onOpened, onSettled }: Props) {
  const { splash } = wedding;
  const [stage, setStage] = useState<Stage>('idle');
  const coarse = useMediaQuery('(pointer: coarse)');
  const reduced = useReducedMotion();
  const ready = useReady();
  const button = useRef<HTMLButtonElement>(null);
  const prepared = useRef<{ atlas: Atlas; shards: Shard[]; width: number } | null>(null);

  const prepare = () => {
    const image = button.current?.querySelector('img');
    const width = image?.offsetWidth ?? 0;
    if (!image || !image.complete || !image.naturalWidth || !width) return null;
    if (prepared.current?.width === width) return prepared.current;
    const dpr = pixelRatio();
    const atlas = prepared.current?.atlas ?? buildAtlas(dpr);
    prepared.current = { atlas, shards: shatter(image, width, image.offsetHeight, dpr), width };
    return prepared.current;
  };

  // Draw the sprites and cut the logo while the visitor is still reading, so the tap answers instantly.
  useEffect(() => {
    if (reduced) return;
    const image = button.current?.querySelector('img');
    let cancel = () => {};
    const schedule = () => {
      cancel = whenIdle(() => {
        prepare();
        // Fonts that only appear inside the invitation: have them ready before the reveal.
        void document.fonts?.load('400 20px "Amiri Quran"', 'وَمِنْ');
      });
    };
    if (image?.complete) schedule();
    else image?.addEventListener('load', schedule, { once: true });
    return () => {
      cancel();
      image?.removeEventListener('load', schedule);
    };
  }, [reduced]);

  const open = () => {
    if (stage !== 'idle') return;
    if (reduced) {
      setStage('fading');
      onOpening();
      onReveal(null);
      window.setTimeout(() => {
        onOpened();
        onSettled();
      }, 360);
      return;
    }
    navigator.vibrate?.(25);
    const sprites = prepare();
    const box = button.current?.querySelector('img')?.getBoundingClientRect();
    const origin = box
      ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    setStage('pressed');
    onReveal(`circle(0px at ${origin.x}px ${origin.y}px)`);
    onOpening();
    startBurst({
      atlas: sprites?.atlas ?? buildAtlas(pixelRatio()),
      shards: sprites?.shards ?? [],
      origin,
      dpr: pixelRatio(),
      desktop: window.innerWidth >= 768,
      onShatter: () => setStage('shattered'),
      onReveal,
      onInteractive: onOpened,
      onDone: onSettled,
    });
  };

  return (
    <section className="splash" aria-label={splash.welcome} data-stage={stage} data-testid="splash">
      <Falling light resting={stage !== 'idle'} />
      <Rails />
      <Corners tone="light" />
      <div className="splash__dust" aria-hidden="true">
        {DUST.map((_, i) => (
          <i key={i} />
        ))}
      </div>
      <div className="splash__content">
        <p className="splash__eyebrow">{splash.eyebrow}</p>
        <p className="splash__welcome">{splash.welcome}</p>
        <div className="splash__stage">
          <span className="splash__halo" aria-hidden="true" />
          <svg className="splash__ring" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
            <circle
              cx="200"
              cy="200"
              r="194"
              fill="none"
              stroke="url(#mca-gold)"
              strokeWidth="1"
              strokeOpacity="0.75"
            />
            <circle
              cx="200"
              cy="200"
              r="186"
              fill="none"
              stroke="url(#mca-gold)"
              strokeWidth="1.6"
              strokeDasharray="0.5 12"
              strokeLinecap="round"
            />
            {[0, 90, 180, 270].map((angle) => (
              <path
                key={angle}
                d="M200 -1L205 6L200 13L195 6Z"
                fill="url(#mca-gold)"
                transform={`rotate(${angle} 200 200)`}
              />
            ))}
          </svg>
          <button ref={button} type="button" className="splash__button" aria-label={splash.openLabel} onClick={open}>
            <Logo className="splash__logo" sizes="(min-width: 566px) 260px, 46vw" eager />
          </button>
        </div>
        <p className="splash__hint" data-ready={ready || undefined}>
          <span className="splash__pulse" aria-hidden="true" />
          {coarse ? splash.hintTouch : splash.hintMouse}
        </p>
      </div>
      {stage === 'fading' && (
        <div className="splash__still" aria-hidden="true">
          <HeartMark />
          <HeartMark />
          <HeartMark />
        </div>
      )}
    </section>
  );
}
