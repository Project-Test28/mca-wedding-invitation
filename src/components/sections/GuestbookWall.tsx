import { Crown, Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatRelative } from '../../lib/dates';
import type { WallEntry } from '../../lib/guestbook';
import type { WallState } from '../../lib/use-wall';
import { HeartMark } from '../illustrations/Ornaments';
import { Button } from '../ui/Button';

const MEDALS = [
  { label: 'أول تهنئة', Icon: Crown },
  { label: 'ثاني تهنئة', Icon: Star },
  { label: 'ثالث تهنئة', Icon: Star },
];

/** The names of the first three guests. Three places from the start, so nothing moves when they are taken. */
export function FirstGuests({ status, first }: { status: WallState['status']; first: WallEntry[] }) {
  return (
    <div className="podium">
      <h3 id="podium-title">أوائل المهنّئين</h3>
      <ol aria-labelledby="podium-title">
        {MEDALS.map(({ label, Icon }, i) => {
          const entry = first.find(({ place }) => place === i + 1);
          return (
            <li key={label} className="podium__place" data-place={i + 1} data-empty={!entry || undefined}>
              <span className="podium__medal" aria-hidden="true">
                <Icon size={22} strokeWidth={1.6} fill="currentColor" fillOpacity={0.25} />
              </span>
              <span className="podium__label">{label}</span>
              <span className="podium__name">
                {entry ? <bdi>{entry.name}</bdi> : status === 'ready' && 'بانتظار صاحبها'}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Place({ place }: { place: number }) {
  const medal = MEDALS[place - 1];
  return (
    <span className="entry__place" data-place={medal && place}>
      {medal ? (
        <>
          <medal.Icon size={16} strokeWidth={1.8} fill="currentColor" fillOpacity={0.3} aria-hidden="true" />
          {medal.label}
        </>
      ) : (
        <>
          <span className="visually-hidden">التهنئة رقم </span>
          {place}
        </>
      )}
    </span>
  );
}

interface Props extends WallState {
  /** The message this visitor has just sent. */
  ownId: string | null;
  onRetry: () => void;
  onMore: () => Promise<void>;
}

/** Published messages, newest first. */
export function GuestbookWall({ status, wall, ownId, onRetry, onMore }: Props) {
  const [loadingMore, setLoadingMore] = useState(false);
  const own = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (ownId) own.current?.scrollIntoView({ block: 'nearest' });
  }, [ownId]);

  if (status === 'loading') {
    return (
      <div className="entries" aria-busy="true">
        <p className="visually-hidden">جارٍ تحميل التهاني</p>
        <div className="entry entry--ghost" aria-hidden="true" />
        <div className="entry entry--ghost" aria-hidden="true" />
      </div>
    );
  }
  if (status === 'error') {
    return (
      <div className="notice">
        <p>تعذّر تحميل التهاني الآن. تحقق من اتصالك بالإنترنت.</p>
        <Button variant="outline" onClick={onRetry}>
          إعادة المحاولة
        </Button>
      </div>
    );
  }
  if (!wall.entries.length) {
    return (
      <div className="notice notice--empty">
        <HeartMark />
        <p>كن أول من يكتب تهنئة</p>
      </div>
    );
  }
  return (
    <>
      <ul className="entries">
        {wall.entries.map((entry) => (
          <li
            key={entry.id}
            ref={entry.id === ownId ? own : undefined}
            className="entry"
            data-own={entry.id === ownId || undefined}
          >
            {entry.place !== null && <Place place={entry.place} />}
            <p className="entry__message">{entry.message}</p>
            <p className="entry__meta">
              <bdi className="entry__name">{entry.name}</bdi>
              <time dateTime={entry.created_at}>{formatRelative(entry.created_at)}</time>
            </p>
          </li>
        ))}
      </ul>
      {wall.hasMore && (
        <Button
          variant="outline"
          className="entries__more"
          busy={loadingMore}
          onClick={async () => {
            setLoadingMore(true);
            await onMore();
            setLoadingMore(false);
          }}
        >
          عرض المزيد
        </Button>
      )}
    </>
  );
}
