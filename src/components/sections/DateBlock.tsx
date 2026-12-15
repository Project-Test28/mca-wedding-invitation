import { wedding } from '../../config/wedding';
import { getDateParts } from '../../lib/dates';
import { Reveal } from '../ui/Section';

export function DateBlock() {
  const { weekday, day, month, year } = getDateParts();
  return (
    <section className="date" aria-label="تاريخ الحفل">
      <Reveal className="date__arch">
        <svg className="date__frame" viewBox="0 0 320 420" aria-hidden="true" focusable="false">
          <path
            d="M8 412V176C8 96 78 44 160 8C242 44 312 96 312 176V412Z"
            fill="none"
            stroke="url(#mca-gold-dark)"
            strokeWidth="1.6"
          />
          <path
            d="M17 403V179C17 104 84 54 160 19C236 54 303 104 303 179V403Z"
            fill="none"
            stroke="url(#mca-gold)"
            strokeWidth="0.9"
          />
          <path
            d="M160 34L164.4 43L174 44L166.8 50.4L169 60L160 55L151 60L153.2 50.4L146 44L155.6 43Z"
            fill="url(#mca-gold-dark)"
          />
        </svg>
        <p className="date__text">
          <time dateTime={wedding.startsAt}>
            <span className="date__weekday">{weekday}</span>
            <span className="date__day">
              <span className="date__number">{day}</span>
            </span>
            <span className="date__month">
              {month} {year}
            </span>
          </time>
        </p>
      </Reveal>
    </section>
  );
}
