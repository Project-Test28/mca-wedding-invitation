import { wedding } from '../config/wedding';
import { getSupabase } from './supabase';

export interface PublicEntry {
  id: string;
  name: string;
  message: string;
  created_at: string;
}

const { pageSize } = wedding.guestbook;

export async function fetchApproved(offset: number): Promise<{ entries: PublicEntry[]; hasMore: boolean } | null> {
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase
      .from('guestbook_entries')
      .select('id, name, message, created_at')
      .eq('status', 'approved') // the owner may be signed in on this browser and is allowed to read more
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + pageSize);
    if (error) return null;
    return { entries: data.slice(0, pageSize), hasMore: data.length > pageSize };
  } catch {
    return null;
  }
}

/** Turns database errors (see private.guestbook_before_insert) into words for the visitor. */
export function submitErrorMessage(error: { message?: string; code?: string }): string {
  const text = error.message ?? '';
  if (text.includes('RATE_LIMIT')) return 'أرسلت عدة تهانٍ للتو، حاول بعد قليل.';
  if (text.includes('LINKS_NOT_ALLOWED')) return 'لا يمكن وضع روابط في التهنئة.';
  if (error.code === '23514') return 'تحقق من طول الاسم والرسالة ثم أعد الإرسال.';
  return 'تعذّر إرسال التهنئة. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.';
}

export async function submitEntry(
  name: string,
  message: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const supabase = await getSupabase();
    // No .select() here: visitors are not allowed to read a message that is still waiting for review.
    const { error } = await supabase.from('guestbook_entries').insert({ name, message });
    return error ? { ok: false, message: submitErrorMessage(error) } : { ok: true };
  } catch {
    return { ok: false, message: submitErrorMessage({}) };
  }
}
