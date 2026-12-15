import { useState } from 'react';
import { supabaseEnv } from '../../lib/env';
import { useOnScreen, useSeen } from '../../lib/hooks';
import { useWall } from '../../lib/use-wall';
import { Reveal, SectionTitle } from '../ui/Section';
import { GuestbookForm } from './GuestbookForm';
import { FirstGuests, GuestbookWall } from './GuestbookWall';

function ConnectedGuestbook() {
  // Far ahead on purpose: the list is in place before the guest reaches it, so nothing below it moves under a finger.
  const [box, near] = useSeen<HTMLDivElement>('2400px 0px');
  const visible = useOnScreen(box);
  const { status, wall, refresh, showMore, add } = useWall(near, visible);
  const [ownId, setOwnId] = useState<string | null>(null);

  return (
    <div ref={box} className="guestbook__body guestbook__body--open">
      <Reveal className="guestbook__first">
        <FirstGuests status={status} first={wall.first} />
      </Reveal>
      <Reveal className="guestbook__form">
        <p className="guestbook__lead">اكتبوا كلمة للعروسين، فهي أجمل ذكرى.</p>
        <GuestbookForm
          onSent={(entry) => {
            add(entry);
            setOwnId(entry.id);
          }}
        />
      </Reveal>
      <div className="guestbook__list">
        <GuestbookWall status={status} wall={wall} ownId={ownId} onRetry={() => void refresh()} onMore={showMore} />
      </div>
    </div>
  );
}

export function Guestbook() {
  return (
    <section className="guestbook" id="guestbook" aria-labelledby="guestbook-title">
      <SectionTitle id="guestbook-title">سجل التهاني</SectionTitle>
      {supabaseEnv ? (
        <ConnectedGuestbook />
      ) : (
        <div className="guestbook__body">
          <div className="notice">
            <p>سجل التهاني غير متاح حاليًا.</p>
          </div>
        </div>
      )}
    </section>
  );
}
