import { LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { wedding } from '../../config/wedding';
import { sendRecoveryEmail, signIn } from '../../lib/auth';
import { AdminCard } from './AdminCard';
import { PasswordField } from './PasswordField';

export function LoginPage({ notice, onSignedIn }: { notice: string | null; onSignedIn: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(notice);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setInfo(null);
    if (!email.trim() || !password) return setError('اكتب البريد وكلمة المرور.');
    setError(null);
    setBusy(true);
    const result = await signIn(email, password);
    if (result.ok) await onSignedIn();
    else {
      setError(result.message);
      setBusy(false);
    }
  };

  const recover = async () => {
    if (!email.trim()) return setError('اكتب البريد أولًا.');
    const result = await sendRecoveryEmail(email);
    if (result.ok) {
      setError(null);
      setInfo('إذا كان البريد مسجّلًا، فستصلك رسالة فيها رابط لتعيين كلمة مرور جديدة.');
    } else setError(result.message);
  };

  return (
    <AdminCard title="إدارة التهاني">
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="admin-email">البريد الإلكتروني</label>
          <input
            id="admin-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <PasswordField label="كلمة المرور" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && (
          <p className="form__error" role="alert">
            {error}
          </p>
        )}
        {info && (
          <p className="form__success" data-visible role="status">
            {info}
          </p>
        )}
        <Button type="submit" icon={LogIn} busy={busy} className="button--wide">
          دخول
        </Button>
      </form>
      {wedding.admin.passwordRecoveryEmail ? (
        <button type="button" className="text-button" onClick={recover}>
          نسيت كلمة المرور؟
        </button>
      ) : (
        <p className="admin-card__help">نسيت كلمة المرور؟ راجع دليل المالك.</p>
      )}
    </AdminCard>
  );
}
