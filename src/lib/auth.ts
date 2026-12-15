import { siteUrl } from './env';
import { getSupabase } from './supabase';

export type Result = { ok: true } | { ok: false; message: string };
export type Access = 'admin' | 'signed-out' | 'denied' | 'error';

interface AuthFailure {
  code?: string;
  status?: number;
  name?: string;
  message?: string;
}

const OFFLINE = 'تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.';
export const DENIED = 'هذا الحساب لا يملك صلاحية الإدارة.';

/** Never reveals whether the address exists: every refused sign-in reads the same. */
export function signInMessage(error: AuthFailure): string {
  if (error.status === 429 || error.code?.includes('rate_limit'))
    return 'محاولات كثيرة متتالية. انتظر دقائق ثم أعد المحاولة.';
  if (error.status && error.status >= 400 && error.status < 500) return 'البريد أو كلمة المرور غير صحيحة.';
  return OFFLINE;
}

export function passwordChangeMessage(error: AuthFailure): string {
  const code = error.code ?? '';
  if (code === 'same_password') return 'اختر كلمة مرور مختلفة عن الحالية.';
  if (code === 'weak_password') return 'كلمة المرور سهلة التخمين. اختر كلمة أطول وأكثر تنوعًا.';
  if (
    code.startsWith('reauth') ||
    code.startsWith('session') ||
    error.name === 'AuthSessionMissingError' ||
    error.status === 401
  ) {
    return 'لأسباب أمنية، سجّل الخروج ثم ادخل من جديد وأعد المحاولة.';
  }
  if (error.status === 429) return 'محاولات كثيرة متتالية. انتظر دقائق ثم أعد المحاولة.';
  return error.status && error.status < 500 ? 'تعذّر تغيير كلمة المرور. راجع الشروط وأعد المحاولة.' : OFFLINE;
}

/** Asks the database, not the browser, whether this session belongs to an administrator. */
export async function checkAccess(): Promise<Access> {
  try {
    const supabase = await getSupabase();
    const { data } = await supabase.auth.getSession();
    if (!data.session) return 'signed-out';
    const { data: isAdmin, error } = await supabase.rpc('is_admin');
    if (error) return 'error';
    if (isAdmin === true) return 'admin';
    await supabase.auth.signOut({ scope: 'local' });
    return 'denied';
  } catch {
    return 'error';
  }
}

export async function signIn(email: string, password: string): Promise<Result> {
  try {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? { ok: false, message: signInMessage(error) } : { ok: true };
  } catch {
    return { ok: false, message: OFFLINE };
  }
}

export async function signOut(): Promise<void> {
  const supabase = await getSupabase();
  await supabase.auth.signOut({ scope: 'local' });
}

export async function changePassword(password: string): Promise<Result> {
  try {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.updateUser({ password });
    return error ? { ok: false, message: passwordChangeMessage(error) } : { ok: true };
  } catch {
    return { ok: false, message: OFFLINE };
  }
}

/** Only reachable when admin.passwordRecoveryEmail is true in the config. */
export async function sendRecoveryEmail(email: string): Promise<Result> {
  try {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${siteUrl()}admin/set-password`,
    });
    if (error && error.status === 429)
      return { ok: false, message: 'أُرسلت رسالة قبل قليل. انتظر دقائق ثم أعد المحاولة.' };
    return error && (!error.status || error.status >= 500) ? { ok: false, message: OFFLINE } : { ok: true };
  } catch {
    return { ok: false, message: OFFLINE };
  }
}
