import { ChevronDown } from 'lucide-react';
import type { CSSProperties, Ref } from 'react';
import { wedding } from '../../config/wedding';
import { getDateParts } from '../../lib/dates';
import { Bunting } from '../illustrations/Festive';
import { Corners, Flourish, WaxSeal } from '../illustrations/Ornaments';
import { Logo } from '../ui/Logo';

/** A pause mark belongs to the word before it: the line may break after the mark, never between the two. */
const verseParts = wedding.texts.verse.split(/(\S+ [\u06D6-\u06DC])/);

const step = (index: number) => ({ '--step': index }) as CSSProperties;

export function Hero({ headingRef }: { headingRef: Ref<HTMLHeadingElement> }) {
  const { texts, groomName, brideDisplay } = wedding;
  const { weekday, day, month, year } = getDateParts();
  return (
    <header className="hero" id="top">
      <div className="hero__frame" aria-hidden="true" />
      <Corners tone="dark" />
      <Bunting />
      <div className="hero__content">
        <div className="enter" style={step(0)}>
          <Logo className="hero__logo" sizes="56px" eager />
        </div>
        <p className="hero__basmala enter" style={step(1)}>
          {texts.basmala}
        </p>
        <blockquote className="hero__verse enter" style={step(2)}>
          <p>{verseParts.map((part, i) => (i % 2 ? <span key={i}>{part}</span> : part))}</p>
          <cite>[{texts.verseSource}]</cite>
        </blockquote>
        <h1 ref={headingRef} tabIndex={-1} className="hero__names">
          <span className="hero__label enter" style={step(3)}>
            {texts.heroLabel}
          </span>
          <span className="hero__groom enter" style={step(4)}>
            {groomName}
          </span>
          <span className="hero__divider enter" style={step(5)}>
            <Flourish center="heart" tone="dark" />
          </span>
          <span className="hero__bride enter" style={step(6)}>
            {brideDisplay}
          </span>
        </h1>
        <div className="enter" style={step(7)}>
          <WaxSeal />
        </div>
        <p className="hero__date enter" style={step(8)}>
          <span>{weekday}</span>
          <i aria-hidden="true" />
          <span>
            {day} {month} {year}
          </span>
        </p>
        <a className="hero__cue enter" style={step(9)} href="#invitation" aria-label="تابع قراءة الدعوة">
          <ChevronDown size={24} strokeWidth={1.4} aria-hidden="true" />
        </a>
      </div>
    </header>
  );
}
