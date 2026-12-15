import { Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { wedding } from '../../config/wedding';
import { submitEntry, type WallEntry } from '../../lib/guestbook';
import { cleanMessage, cleanName, countChars, looksAutomated, messageError, nameError } from '../../lib/validation';
import { Button } from '../ui/Button';

const THANKS = 'شكرًا لك! نُشرت تهنئتك';

export function GuestbookForm({ onSent }: { onSent: (entry: WallEntry) => void }) {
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
    nameField.current?.blur(); // closes the phone's keyboard, which would hide the new message
    messageField.current?.blur();
    onSent(result.entry);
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
