import type { ReactNode } from 'react';
import { useSeen } from '../../lib/hooks';
import { Flourish } from '../illustrations/Ornaments';

/** Fades its content up once, the first time it is scrolled into view. */
export function Reveal({
  children,
  className = '',
  from = 'below',
}: {
  children: ReactNode;
  className?: string;
  from?: 'below' | 'start' | 'end';
}) {
  const [ref, seen] = useSeen<HTMLDivElement>('0px 0px -8% 0px');
  return (
    <div ref={ref} className={`reveal ${className}`} data-from={from} data-seen={seen || undefined}>
      {children}
    </div>
  );
}

export function SectionTitle({
  id,
  children,
  tone = 'dark',
}: {
  id: string;
  children: ReactNode;
  tone?: 'light' | 'dark';
}) {
  return (
    <Reveal className="section-title">
      <h2 id={id}>{children}</h2>
      <Flourish tone={tone} />
    </Reveal>
  );
}
