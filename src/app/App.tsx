import { lazy, Suspense } from 'react';
import { OrnamentDefs } from '../components/illustrations/Ornaments';
import { ToastProvider } from '../components/ui/Toast';
import { InvitationPage } from '../pages/InvitationPage';
import { NotFound } from '../pages/NotFound';
import type { Route } from './router';

const AdminApp = lazy(() => import('../pages/admin/AdminApp'));

export function App({ route }: { route: Route }) {
  return (
    <ToastProvider>
      <OrnamentDefs />
      {route === 'invitation' && <InvitationPage />}
      {route === 'not-found' && <NotFound />}
      {(route === 'admin' || route === 'set-password') && (
        <Suspense fallback={<div className="page-loading" role="status" aria-label="جارٍ التحميل" />}>
          <AdminApp page={route} />
        </Suspense>
      )}
    </ToastProvider>
  );
}
