import { useEffect, useState } from 'react';
import { useToast } from '../../components/ui/toast-context';
import { BASE } from '../../lib/env';
import { getSupabase } from '../../lib/supabase';
import { AdminCard } from './AdminCard';
import { NewPasswordForm } from './NewPasswordForm';

type State = 'checking' | 'ready' | 'invalid' | 'done';

/** Landing page of recovery and invitation links: supabase-js turns the link into a session. */
export function SetPasswordPage() {
  const notify = useToast();
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    const ready = () => active && setState((old) => (old === 'done' ? old : 'ready'));
    void (async () => {
      try {
        const supabase = await getSupabase();
        const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
          // PASSWORD_RECOVERY for recovery links, SIGNED_IN for type=invite.
          if (session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) ready();
        });
        unsubscribe = () => listener.subscription.unsubscribe();
        const { data } = await supabase.auth.getSession();
        if (data.session) ready();
        else if (active) setState((old) => (old === 'checking' ? 'invalid' : old));
      } catch {
        if (active) setState('invalid');
      }
    })();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return (
    <AdminCard title="تعيين كلمة المرور">
      {state === 'checking' && <p role="status">جارٍ التحقق من الرابط</p>}
      {state === 'invalid' && (
        <>
          <p className="form__error" role="alert">
            الرابط غير صالح أو انتهت صلاحيته.
          </p>
          <a className="button button--outline" href={`${BASE}admin`}>
            <span>الذهاب إلى صفحة الدخول</span>
          </a>
        </>
      )}
      {state === 'ready' && (
        <NewPasswordForm
          onDone={() => {
            setState('done');
            notify('تم حفظ كلمة المرور الجديدة');
          }}
        />
      )}
      {state === 'done' && (
        <>
          <p className="form__success" data-visible role="status">
            تم حفظ كلمة المرور الجديدة.
          </p>
          <a className="button button--primary" href={`${BASE}admin`}>
            <span>الذهاب إلى إدارة التهاني</span>
          </a>
        </>
      )}
    </AdminCard>
  );
}
