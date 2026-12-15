import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { checkAccess, DENIED, type Access } from '../../lib/auth';
import { supabaseEnv } from '../../lib/env';
import { AdminCard } from './AdminCard';
import { DashboardPage } from './DashboardPage';
import { LoginPage } from './LoginPage';
import { SetPasswordPage } from './SetPasswordPage';
import './admin.css';

export default function AdminApp({ page }: { page: 'admin' | 'set-password' }) {
  useEffect(() => {
    document.title = 'إدارة التهاني';
    document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex,nofollow');
  }, []);

  if (!supabaseEnv) {
    return (
      <AdminCard title="إدارة التهاني">
        <p>لوحة الإدارة غير متاحة، لأن الموقع غير مربوط بقاعدة البيانات بعد.</p>
      </AdminCard>
    );
  }
  return page === 'set-password' ? <SetPasswordPage /> : <AdminGate />;
}

/** Only decides what to draw. What an account may read or change is decided by row level security. */
function AdminGate() {
  const [access, setAccess] = useState<Access | 'checking'>('checking');
  const refresh = useCallback(async () => setAccess(await checkAccess()), []);

  useEffect(() => {
    let active = true;
    void checkAccess().then((result) => active && setAccess(result));
    return () => {
      active = false;
    };
  }, []);

  if (access === 'checking') return <div className="admin-entry" role="status" aria-label="جارٍ التحميل" />;
  if (access === 'admin') return <DashboardPage onSignedOut={() => setAccess('signed-out')} />;
  if (access === 'error') {
    return (
      <AdminCard title="إدارة التهاني">
        <p>تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.</p>
        <Button onClick={refresh}>إعادة المحاولة</Button>
      </AdminCard>
    );
  }
  return <LoginPage key={access} notice={access === 'denied' ? DENIED : null} onSignedIn={refresh} />;
}
