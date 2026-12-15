import { useEffect, useRef } from 'react';
import { wedding } from '../../config/wedding';
import { formatClock } from '../../lib/dates';
import { useReducedMotion } from '../../lib/hooks';
import { ProgramArt } from '../illustrations/ProgramArt';
import { Reveal, SectionTitle } from '../ui/Section';

export function Timeline() {
  const track = useRef<HTMLDivElement>(null);
  const thread = useRef<SVGLineElement>(null);
  const reduced = useReducedMotion();

  // The golden thread is drawn as far as the visitor has scrolled.
  useEffect(() => {
    const box = track.current;
    const line = thread.current;
    if (!box || !line) return;
    if (reduced) {
      line.style.strokeDashoffset = '0';
      return;
    }
    let frame = 0;
    const draw = () => {
      frame = 0;
      const { top, height } = box.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (window.innerHeight * 0.72 - top) / height));
      line.style.strokeDashoffset = String(1 - progress);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [reduced]);

  return (
    <section className="program" id="program" aria-labelledby="program-title">
      <SectionTitle id="program-title">برنامج الحفل</SectionTitle>
      <div className="timeline" ref={track}>
        <svg className="timeline__thread" width="2" height="100%" aria-hidden="true" focusable="false">
          <line x1="1" y1="0" x2="1" y2="100%" className="timeline__base" />
          <line ref={thread} x1="1" y1="0" x2="1" y2="100%" pathLength={1} className="timeline__drawn" />
        </svg>
        <ol>
          {wedding.program.map((item, index) => {
            const { clock, period } = formatClock(item.time);
            const side = index % 2 ? 'end' : 'start';
            return (
              <li key={item.time} className="timeline__item" data-side={side}>
                <Reveal className="timeline__node">
                  <ProgramArt name={item.illustration} />
                </Reveal>
                <Reveal className="timeline__card" from={side}>
                  <time className="timeline__time" dateTime={item.time}>
                    <b>{clock}</b> {period}
                  </time>
                  <h3>{item.title}</h3>
                  <p>{item.note}</p>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
