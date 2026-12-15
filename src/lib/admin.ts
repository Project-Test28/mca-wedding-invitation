import { asEntries, WALL_COLUMNS, type WallEntry } from './guestbook';
import { getSupabase } from './supabase';

/** `published`: what visitors see. `hidden`: messages refused in the past, kept out of sight until they are deleted. */
export type List = 'published' | 'hidden';
export type AdminEntry = WallEntry;
export type Counts = Record<List, number>;

export interface AdminPage {
  entries: AdminEntry[];
  counts: Counts;
}

export const ADMIN_PAGE = 20;

/** The newest `count` messages of one list, and the size of both. Published messages carry their place. */
export async function fetchMessages(list: List, count: number): Promise<AdminPage | null> {
  try {
    const supabase = await getSupabase();
    const published = supabase
      .from('guestbook_wall')
      .select(WALL_COLUMNS, { count: 'exact' })
      .order('place', { ascending: false })
      .limit(list === 'published' ? count : 1);
    const hidden = supabase
      .from('guestbook_entries')
      .select('id, name, message, created_at', { count: 'exact' })
      .neq('status', 'approved')
      .order('created_at', { ascending: false })
      .order('id')
      .limit(list === 'hidden' ? count : 1);
    const [seen, unseen] = await Promise.all([published, hidden]);
    if (seen.error || unseen.error) return null;
    return {
      entries: list === 'published' ? asEntries(seen.data) : unseen.data.map((entry) => ({ ...entry, place: null })),
      counts: { published: seen.count ?? 0, hidden: unseen.count ?? 0 },
    };
  } catch {
    return null;
  }
}

/** Row level security answers a forbidden deletion with zero rows, so success means exactly one row came back. */
export async function removeEntry(id: string): Promise<boolean> {
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.from('guestbook_entries').delete().eq('id', id).select('id');
    return !error && data.length === 1;
  } catch {
    return false;
  }
}
