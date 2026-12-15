import { Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { wedding } from '../../config/wedding';
import { formatRelative } from '../../lib/dates';
import { supabaseEnv } from '../../lib/env';
import { fetchApproved, submitEntry, type PublicEntry } from '../../lib/guestbook';
import { useSeen } from '../../lib/hooks';
import { cleanMessage, cleanName, countChars, looksAutomated, messageError, nameError } from '../../lib/validation';
import { HeartMark } from '../illustrations/Ornaments';
import { Button } from '../ui/Button';
import { Reveal, SectionTitle } from '../ui/Section';

const THANKS = 'شكرًا لك! وصلت تهنئتك، وستظهر بعد مراجعتها.';

function GuestbookForm() {
  const { messageMax, nameMax } = wedding.guestbook;
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{ name?: string | null; message?: string | null; form?: string | null }>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const shownAt = useRef(0);
  const trap = useRef<HTMLInputElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const length = countChars(cleanMessage(message));

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSent(false);
    const found = { name: nameError(name), message: messageError(message) };
    setErrors(found);
    if (found.name) return nameField.current?.focus();
    if (found.message) return messageField.current?.focus();
    if (looksAutomated({ honeypot: trap.current?.value ?? '', shownAt: shownAt.current, now: Date.now() })) {
      setErrors({ form: 'انتظر لحظة ثم أعد الإرسال من فضلك.' });
      return;
    }
    setSending(true);
    const result = await submitEntry(cleanName(name), cleanMessage(message));
    setSending(false);
    if (!result.ok) return setErrors({ form: result.message });
    setName('');
    setMessage('');
    setErrors({});
    shownAt.current = Date.now();
    setSent(true);
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="guest-name">الاسم</label>
        <input
          ref={nameField}
          id="guest-name"
          name="name"
          autoComplete="name"
          maxLength={nameMax + 20}
          value={name}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'guest-name-error' : undefined}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((old) => ({ ...old, name: nameError(e.target.value) }));
          }}
        />
        {errors.name && (
          <p className="field__error" id="guest-name-error">
            {errors.name}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="guest-message">رسالة التهنئة</label>
        <textarea
          ref={messageField}
          id="guest-message"
          name="message"
          rows={4}
          value={message}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? 'guest-message-error guest-message-count' : 'guest-message-count'}
          onChange={(e) => {
            setMessage(e.target.value);
            if (errors.message) setErrors((old) => ({ ...old, message: messageError(e.target.value) }));
          }}
        />
        <div className="field__foot">
          {errors.message ? (
            <p className="field__error" id="guest-message-error">
              {errors.message}
            </p>
          ) : (
            <span />
          )}
          <span className="field__count" id="guest-message-count" data-over={length > messageMax || undefined}>
            <bdi dir="ltr">
              {length} / {messageMax}
            </bdi>
            <span className="visually-hidden"> حرف</span>
          </span>
        </div>
      </div>
      <div className="trap" aria-hidden="true">
        <label htmlFor="guest-website">اترك هذا الحقل فارغًا</label>
        <input ref={trap} id="guest-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {errors.form && (
        <p className="form__error" role="alert">
          {errors.form}
        </p>
      )}
      <Button type="submit" icon={Send} busy={sending} className="button--wide">
        {sending ? 'جارٍ الإرسال' : 'إرسال التهنئة'}
      </Button>
      <p className="form__success" role="status" data-visible={sent || undefined}>
        {sent && THANKS}
      </p>
    </form>
  );
}

interface ListState {
  status: 'loading' | 'ready' | 'error';
  entries: PublicEntry[];
  hasMore: boolean;
}

function GuestbookList() {
  const [list, setList] = useState<ListState>({ status: 'loading', entries: [], hasMore: false });
  const [loadingMore, setLoadingMore] = useState(false);

  const receive = useCallback((offset: number, page: Awaited<ReturnType<typeof fetchApproved>>) => {
    setList((old) => {
      if (!page) return { ...old, status: 'error' };
      const kept = offset ? old.entries : [];
      const known = new Set(kept.map((entry) => entry.id));
      return {
        status: 'ready',
        entries: [...kept, ...page.entries.filter((entry) => !known.has(entry.id))],
        hasMore: page.hasMore,
      };
    });
  }, []);

  useEffect(() => {
    let active = true;
    void fetchApproved(0).then((page) => active && receive(0, page));
    return () => {
      active = false;
    };
  }, [receive]);

  const load = async (offset: number) => receive(offset, await fetchApproved(offset));

  if (list.status === 'loading') {
    return (
      <div className="entries" aria-busy="true">
        <p className="visually-hidden">جارٍ تحميل التهاني</p>
        <div className="entry entry--ghost" aria-hidden="true" />
        <div className="entry entry--ghost" aria-hidden="true" />
      </div>
    );
  }
  if (list.status === 'error' && !list.entries.length) {
    return (
      <div className="notice">
        <p>تعذّر تحميل التهاني الآن. تحقق من اتصالك بالإنترنت.</p>
        <Button variant="outline" onClick={() => void load(0)}>
          إعادة المحاولة
        </Button>
      </div>
    );
  }
  if (!list.entries.length) {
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
        {list.entries.map((entry) => (
          <li key={entry.id} className="entry">
            <p className="entry__message">{entry.message}</p>
            <p className="entry__meta">
              <bdi className="entry__name">{entry.name}</bdi>
              <time dateTime={entry.created_at}>{formatRelative(entry.created_at)}</time>
            </p>
          </li>
        ))}
      </ul>
      {list.hasMore && (
        <Button
          variant="outline"
          className="entries__more"
          busy={loadingMore}
          onClick={async () => {
            setLoadingMore(true);
            await load(list.entries.length);
            setLoadingMore(false);
          }}
        >
          عرض المزيد
        </Button>
      )}
    </>
  );
}

export function Guestbook() {
  // Far ahead on purpose: the list is in place before the guest reaches it, so nothing below it moves under a finger.
  const [ref, near] = useSeen<HTMLDivElement>('2400px 0px');
  return (
    <section className="guestbook" id="guestbook" aria-labelledby="guestbook-title">
      <SectionTitle id="guestbook-title">سجل التهاني</SectionTitle>
      <div ref={ref} className="guestbook__body">
        {supabaseEnv ? (
          <>
            <Reveal className="guestbook__form">
              <p className="guestbook__lead">اكتبوا كلمة للعروسين، فهي أجمل ذكرى.</p>
              <GuestbookForm />
            </Reveal>
            <div className="guestbook__list">{near && <GuestbookList />}</div>
          </>
        ) : (
          <div className="notice">
            <p>سجل التهاني غير متاح حاليًا.</p>
          </div>
        )}
      </div>
    </section>
  );
}
