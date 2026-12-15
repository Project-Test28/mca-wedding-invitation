import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { wedding } from '../../config/wedding';
import { changePassword } from '../../lib/auth';
import { passwordError, passwordStrength } from '../../lib/validation';
import { PasswordField } from './PasswordField';

const STRENGTH = ['ضعيفة', 'مقبولة', 'جيدة', 'قوية'] as const;

/** Used inside the dashboard and on /admin/set-password. Needs no e-mail. */
export function NewPasswordForm({ onDone, extra }: { onDone: () => void; extra?: ReactNode }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hintId = useId();
  const strength = passwordStrength(password);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = passwordError(password, confirm);
    setError(found);
    if (found || busy) return;
    setBusy(true);
    const result = await changePassword(password);
    setBusy(false);
    if (result.ok) onDone();
    else setError(result.message);
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <PasswordField
        label="كلمة المرور الجديدة"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        describedBy={hintId}
        invalid={Boolean(error)}
      />
      <div className="strength" id={hintId}>
        <div className="strength__bar" data-level={password ? strength : undefined} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <span>
          {password ? `قوة كلمة المرور: ${STRENGTH[strength]}` : `${wedding.admin.minPasswordLength} حرفًا على الأقل`}
        </span>
      </div>
      <PasswordField
        label="تأكيد كلمة المرور"
        value={confirm}
        onChange={setConfirm}
        autoComplete="new-password"
        invalid={Boolean(error)}
      />
      {error && (
        <p className="form__error" role="alert">
          {error}
        </p>
      )}
      <div className="form__actions">
        <Button type="submit" busy={busy}>
          حفظ كلمة المرور
        </Button>
        {extra}
      </div>
    </form>
  );
}
