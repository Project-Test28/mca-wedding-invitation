import { Check, KeyRound, LogOut, RefreshCw, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Logo } from '../../components/ui/Logo';
import { useToast } from '../../components/ui/toast-context';
import {
  fetchCounts,
  fetchEntries,
  removeEntry,
  setStatus,
  type AdminEntry,
  type Counts,
  type Status,
  type Tab,
} from '../../lib/admin';
import { signOut } from '../../lib/auth';
import { formatDateTime } from '../../lib/dates';
import { NewPasswordForm } from './NewPasswordForm';

const TABS: { id: Tab; label: string; empty: string }[] = [
  { id: 'pending', label: 'بانتظار المراجعة', empty: 'لا توجد تهانٍ بانتظار المراجعة.' },
  { id: 'approved', label: 'المنشورة', empty: 'لم تُنشر أي تهنئة بعد.' },
  { id: 'rejected', label: 'المرفوضة', empty: 'لا توجد تهانٍ مرفوضة.' },
  { id: 'all', label: 'الكل', empty: 'لم تصل أي تهنئة بعد.' },
];
const STATUS_LABEL: Record<Status, string> = { pending: 'بانتظار المراجعة', approved: 'منشورة', rejected: 'مرفوضة' };
const FAILED = 'تعذّر تنفيذ الإجراء، ولم يتغير شيء. أعد المحاولة.';

interface ListState {
  status: 'loading' | 'ready' | 'error';
  entries: AdminEntry[];
  hasMore: boolean;
}

export function DashboardPage({ onSignedOut }: { onSignedOut: () => void }) {
  const notify = useToast();
  const [tab, setTab] = useState<Tab>('pending');
  const [counts, setCounts] = useState<Counts | null>(null);
  const [list, setList] = useState<ListState>({ status: 'loading', entries: [], hasMore: false });
  const [toDelete, setToDelete] = useState<AdminEntry | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const request = useRef(0);

  const receive = useCallback(
    (offset: number, page: Awaited<ReturnType<typeof fetchEntries>>, totals: Counts | null) => {
      if (totals) setCounts(totals);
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
    },
    [],
  );

  const load = useCallback(
    (which: Tab, offset = 0) => {
      const id = ++request.current;
      return Promise.all([fetchEntries(which, offset), fetchCounts()]).then(([page, totals]) => {
        if (id === request.current) receive(offset, page, totals); // otherwise a newer tab or refresh has taken over
      });
    },
    [receive],
  );

  useEffect(() => {
    void load('pending');
  }, [load]);

  const open = (next: Tab) => {
    setTab(next);
    setList({ status: 'loading', entries: [], hasMore: false });
    void load(next);
  };

  /** Shows the result at once, then puts everything back if the database refuses. */
  const apply = async (entry: AdminEntry, next: Status | null) => {
    const before = { list, counts };
    setList((old) => ({
      ...old,
      entries:
        next && tab === 'all'
          ? old.entries.map((item) => (item.id === entry.id ? { ...item, status: next } : item))
          : old.entries.filter((item) => item.id !== entry.id),
    }));
    setCounts(
      (old) => old && { ...old, [entry.status]: old[entry.status] - 1, ...(next ? { [next]: old[next] + 1 } : {}) },
    );

    const ok = next ? await setStatus(entry.id, next) : await removeEntry(entry.id);
    if (ok)
      return notify(
        next === 'approved' ? 'نُشرت التهنئة' : next === 'rejected' ? 'رُفضت التهنئة' : 'حُذفت التهنئة نهائيًا',
      );
    setList(before.list);
    setCounts(before.counts);
    notify(FAILED, 'error');
  };

  const leave = async () => {
    try {
      await signOut();
    } finally {
      onSignedOut();
    }
  };

  const total = counts && counts.pending + counts.approved + counts.rejected;
  const current = TABS.find((item) => item.id === tab);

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
        <div className="tabs" role="group" aria-label="تصفية التهاني حسب الحالة">
          {TABS.map(({ id, label }) => {
            const value = id === 'all' ? total : counts?.[id];
            return (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => open(id)}>
                <b>{value ?? '–'}</b>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div className="dashboard__row">
          <h2>{current?.label}</h2>
          <Button variant="quiet" icon={RefreshCw} onClick={() => open(tab)}>
            تحديث
          </Button>
        </div>

        {list.status === 'loading' && (
          <div aria-busy="true" role="status" aria-label="جارٍ تحميل التهاني">
            <div className="entry entry--ghost" />
          </div>
        )}
        {list.status === 'error' && (
          <div className="notice">
            <p>تعذّر تحميل التهاني. تحقق من الإنترنت ثم أعد المحاولة.</p>
            <Button variant="outline" onClick={() => open(tab)}>
              إعادة المحاولة
            </Button>
          </div>
        )}
        {list.status === 'ready' && !list.entries.length && (
          <div className="notice">
            <p>{current?.empty}</p>
          </div>
        )}

        <ul className="review">
          {list.entries.map((entry) => (
            <li key={entry.id} className="review__card" data-status={entry.status}>
              <div className="review__head">
                <bdi className="entry__name">{entry.name}</bdi>
                <span className="review__status">{STATUS_LABEL[entry.status]}</span>
              </div>
              <p className="entry__message">{entry.message}</p>
              <time className="review__time" dateTime={entry.created_at}>
                {formatDateTime(entry.created_at)}
              </time>
              <div className="review__actions">
                {entry.status !== 'approved' && (
                  <Button icon={Check} onClick={() => apply(entry, 'approved')}>
                    قبول
                  </Button>
                )}
                {entry.status !== 'rejected' && (
                  <Button variant="outline" icon={X} onClick={() => apply(entry, 'rejected')}>
                    رفض
                  </Button>
                )}
                <Button variant="danger" icon={Trash2} onClick={() => setToDelete(entry)}>
                  حذف
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {list.hasMore && (
          <Button variant="outline" className="entries__more" onClick={() => void load(tab, list.entries.length)}>
            عرض المزيد
          </Button>
        )}
      </main>

      {toDelete && (
        <Dialog title="حذف التهنئة نهائيًا؟" onClose={() => setToDelete(null)}>
          <p>
            ستُحذف تهنئة <bdi>{toDelete.name}</bdi> ولن يمكن استرجاعها. إذا أردت إخفاءها فقط فاختر «رفض».
          </p>
          <div className="dialog__actions">
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                setToDelete(null);
                void apply(toDelete, null);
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
