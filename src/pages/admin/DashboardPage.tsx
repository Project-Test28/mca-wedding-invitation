import { KeyRound, LogOut, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Logo } from '../../components/ui/Logo';
import { useToast } from '../../components/ui/toast-context';
import { ADMIN_PAGE, fetchMessages, removeEntry, type AdminEntry, type AdminPage, type List } from '../../lib/admin';
import { signOut } from '../../lib/auth';
import { formatDateTime } from '../../lib/dates';
import { NewPasswordForm } from './NewPasswordForm';

const TITLE: Record<List, string> = { published: 'التهاني المنشورة', hidden: 'مخفية سابقًا' };
const FAILED = 'تعذّر تنفيذ الإجراء، ولم يتغير شيء. أعد المحاولة.';

interface State extends AdminPage {
  status: 'loading' | 'ready' | 'error';
}
const START: State = { status: 'loading', entries: [], counts: { published: 0, hidden: 0 } };

export function DashboardPage({ onSignedOut }: { onSignedOut: () => void }) {
  const notify = useToast();
  const [list, setList] = useState<List>('published');
  const [{ status, entries, counts }, setState] = useState<State>(START);
  const [toDelete, setToDelete] = useState<AdminEntry | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const size = useRef(ADMIN_PAGE);
  const request = useRef(0);

  /** Always read from the top: the places are counted by the database, and change when a message is deleted. */
  const load = useCallback(async (which: List) => {
    const id = ++request.current;
    const page = await fetchMessages(which, size.current);
    if (id !== request.current) return; // a newer list or refresh has taken over
    setState((old) => (page ? { status: 'ready', ...page } : { ...old, status: 'error' }));
  }, []);

  useEffect(() => {
    void load('published');
  }, [load]);

  const open = (which: List) => {
    size.current = ADMIN_PAGE;
    setList(which);
    setState((old) => ({ ...old, status: 'loading', entries: [] }));
    void load(which);
  };

  /** Disappears at once, and comes back if the database refuses. */
  const remove = async (entry: AdminEntry) => {
    const before = { status, entries, counts };
    request.current++; // an answer still on its way would bring the message back
    setState((old) => ({
      ...old,
      entries: old.entries.filter(({ id }) => id !== entry.id),
      counts: { ...old.counts, [list]: old.counts[list] - 1 },
    }));
    if (await removeEntry(entry.id)) {
      notify('حُذفت التهنئة نهائيًا');
      void load(list);
    } else {
      setState(before);
      notify(FAILED, 'error');
    }
  };

  const leave = async () => {
    try {
      await signOut();
    } finally {
      onSignedOut();
    }
  };

  return (
    <div className="dashboard">
      <header className="dashboard__head">
        <div className="dashboard__bar">
          <Logo className="dashboard__logo" sizes="34px" eager />
          <h1>إدارة التهاني</h1>
          <div className="dashboard__tools">
            <button type="button" onClick={() => setChangingPassword(true)}>
              <KeyRound size={20} strokeWidth={1.6} aria-hidden="true" />
              <span>تغيير كلمة المرور</span>
            </button>
            <button type="button" onClick={leave}>
              <LogOut size={20} strokeWidth={1.6} aria-hidden="true" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard__main">
        <div className="dashboard__row">
          <h2>
            {TITLE[list]} <b>{status === 'loading' ? '–' : counts[list]}</b>
          </h2>
          <Button variant="quiet" icon={RefreshCw} onClick={() => open(list)}>
            تحديث
          </Button>
        </div>
        {(counts.hidden > 0 || list === 'hidden') && (
          <button
            type="button"
            className="filter"
            aria-pressed={list === 'hidden'}
            onClick={() => open(list === 'hidden' ? 'published' : 'hidden')}
          >
            {TITLE.hidden} <b>{counts.hidden}</b>
          </button>
        )}

        {status === 'loading' && (
          <div aria-busy="true" role="status" aria-label="جارٍ تحميل التهاني">
            <div className="entry entry--ghost" />
          </div>
        )}
        {status === 'error' && (
          <div className="notice">
            <p>تعذّر تحميل التهاني. تحقق من الإنترنت ثم أعد المحاولة.</p>
            <Button variant="outline" onClick={() => open(list)}>
              إعادة المحاولة
            </Button>
          </div>
        )}
        {status === 'ready' && !entries.length && (
          <div className="notice">
            <p>{list === 'hidden' ? 'لا توجد تهانٍ مخفية.' : 'لم تصل أي تهنئة بعد.'}</p>
          </div>
        )}

        <ul className="review">
          {entries.map((entry) => (
            <li key={entry.id} className="review__card">
              <div className="review__head">
                {entry.place !== null && (
                  <span className="review__place">
                    <span className="visually-hidden">التهنئة رقم </span>
                    {entry.place}
                  </span>
                )}
                <bdi className="entry__name">{entry.name}</bdi>
              </div>
              <p className="entry__message">{entry.message}</p>
              <div className="review__foot">
                <time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time>
                <Button variant="danger" icon={Trash2} onClick={() => setToDelete(entry)}>
                  حذف
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {entries.length > 0 && entries.length < counts[list] && (
          <Button
            variant="outline"
            className="entries__more"
            onClick={() => {
              size.current += ADMIN_PAGE;
              void load(list);
            }}
          >
            عرض المزيد
          </Button>
        )}
      </main>

      {toDelete && (
        <Dialog title="حذف التهنئة نهائيًا؟" onClose={() => setToDelete(null)}>
          <p>
            ستُحذف تهنئة <bdi>{toDelete.name}</bdi> من الموقع، ولن يمكن استرجاعها.
          </p>
          <div className="dialog__actions">
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                setToDelete(null);
                void remove(toDelete);
              }}
            >
              حذف
            </Button>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              إلغاء
            </Button>
          </div>
        </Dialog>
      )}

      {changingPassword && (
        <Dialog title="تغيير كلمة المرور" onClose={() => setChangingPassword(false)}>
          <NewPasswordForm
            onDone={() => {
              setChangingPassword(false);
              notify('تم تغيير كلمة المرور');
            }}
            extra={
              <Button variant="outline" onClick={() => setChangingPassword(false)}>
                إلغاء
              </Button>
            }
          />
        </Dialog>
      )}
    </div>
  );
}
