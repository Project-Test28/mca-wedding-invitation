import { CircleAlert, CircleCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type Notify } from './toast-context';

interface Toast {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const nextId = useRef(0);
  const notify = useCallback<Notify>(
    (message, tone = 'success') => setToast({ id: ++nextId.current, message, tone }),
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 6000 : 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={notify}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast toast--${toast.tone}`}>
            {toast.tone === 'success' ? (
              <CircleCheck size={20} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              <CircleAlert size={20} strokeWidth={1.7} aria-hidden="true" />
            )}
            <span>{toast.message}</span>
          </div>
        )}
      </div>
    </ToastContext>
  );
}
