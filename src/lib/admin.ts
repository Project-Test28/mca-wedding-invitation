import { getSupabase } from './supabase';

export type Status = 'pending' | 'approved' | 'rejected';
export type Tab = Status | 'all';

export interface AdminEntry {
  id: string;
  name: string;
  message: string;
  status: Status;
  created_at: string;
}

export type Counts = Record<Status, number>;
export const ADMIN_PAGE = 20;

export async function fetchCounts(): Promise<Counts | null> {
  try {
    const supabase = await getSupabase();
    const count = async (status: Status) => {
      const { count: total, error } = await supabase
        .from('guestbook_entries')
        .select('id', { count: 'exact', head: true })
        .eq('status', status);
      if (error) throw error;
      return total ?? 0;
    };
    const [pending, approved, rejected] = await Promise.all([count('pending'), count('approved'), count('rejected')]);
    return { pending, approved, rejected };
  } catch {
    return null;
  }
}

export async function fetchEntries(
  tab: Tab,
  offset: number,
): Promise<{ entries: AdminEntry[]; hasMore: boolean } | null> {
  try {
    const supabase = await getSupabase();
    let query = supabase.from('guestbook_entries').select('id, name, message, status, created_at');
    if (tab !== 'all') query = query.eq('status', tab);
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + ADMIN_PAGE);
    if (error) return null;
    return { entries: data.slice(0, ADMIN_PAGE) as AdminEntry[], hasMore: data.length > ADMIN_PAGE };
  } catch {
    return null;
  }
}

/** Row level security answers a forbidden change with zero rows, so success means exactly one row came back. */
export async function setStatus(id: string, status: Status): Promise<boolean> {
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.from('guestbook_entries').update({ status }).eq('id', id).select('id');
    return !error && data.length === 1;
  } catch {
    return false;
  }
}

export async function removeEntry(id: string): Promise<boolean> {
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.from('guestbook_entries').delete().eq('id', id).select('id');
    return !error && data.length === 1;
  } catch {
    return false;
  }
}
