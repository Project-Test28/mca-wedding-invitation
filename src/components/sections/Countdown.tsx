import { useEffect, useState } from 'react';
import { wedding } from '../../config/wedding';
import { describeRemaining, getRemaining, msToNextTick } from '../../lib/countdown';
import { Corners, Flourish } from '../illustrations/Ornaments';
import { Reveal } from '../ui/Section';

const target = Date.parse(wedding.startsAt);

function useCountdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const wait = msToNextTick(target, current);
      if (wait > 0) timer = window.setTimeout(tick, wait + 4);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return getRemaining(target, now);
}

export function Countdown() {
  const left = useCountdown();
  const units = [
    { label: 'الأيام', value: left.days },
    { label: 'الساعات', value: left.hours },
    { label: 'الدقائق', value: left.minutes },
    { label: 'الثواني', value: left.seconds },
  ];
  return (
    <section className="countdown" id="countdown" aria-labelledby="countdown-title">
      <Corners tone="light" />
      <Reveal className="countdown__inner">
        <h2 id="countdown-title">{wedding.texts.countdownTitle}</h2>
        <Flourish tone="light" />
        {/* The numbers change every second; screen readers get one sentence that changes every minute. */}
        <div className="countdown__units" aria-hidden="true">
          {units.map(({ label, value }) => (
            <div key={label} className="countdown__unit">
              <span className="countdown__value">
                <span key={value}>{String(value).padStart(2, '0')}</span>
              </span>
              <span className="countdown__label">{label}</span>
            </div>
          ))}
        </div>
        {left.done && <p className="countdown__done">{wedding.texts.countdownDone}</p>}
        <p className="visually-hidden" aria-live="polite">
          {left.done ? '' : describeRemaining(left)}
        </p>
      </Reveal>
    </section>
  );
}
