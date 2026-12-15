import { Eye, EyeOff } from 'lucide-react';
import { useId, useState } from 'react';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  describedBy?: string;
  invalid?: boolean;
}

export function PasswordField({ label, value, onChange, autoComplete, describedBy, invalid }: Props) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          dir="ltr"
          value={value}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          aria-pressed={shown}
        >
          {shown ? (
            <EyeOff size={21} strokeWidth={1.6} aria-hidden="true" />
          ) : (
            <Eye size={21} strokeWidth={1.6} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
