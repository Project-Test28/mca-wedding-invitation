import { wedding } from '../config/wedding';
import { getSupabase } from './supabase';

export interface WallEntry {
  id: string;
  name: string;
  message: string;
  created_at: string;
  /** 1 for the first message ever sent. Counted by the database (public.guestbook_wall). */
  place: number | null;
}

export interface Wall {
  /** Newest first. */
  entries: WallEntry[];
  /** The first three guests, in order. */
  first: WallEntry[];
  hasMore: boolean;
}

export const WALL_COLUMNS = 'id, name, message, created_at, place';
/** PostgREST describes every column of a view as nullable; these never are. */
export const asEntries = (rows: unknown) => rows as WallEntry[];

/** The newest `count` messages. Always read from the top, so the numbers stay right after a message comes or goes. */
export async function fetchWall(count: number): Promise<Wall | null> {
  try {
    const supabase = await getSupabase();
    const wall = () => supabase.from('guestbook_wall').select(WALL_COLUMNS);
    const [newest, first] = await Promise.all([
      wall().order('place', { ascending: false }).limit(count),
      wall().lte('place', 3).order('place'),
    ]);
    if (newest.error || first.error) return null;
    const entries = asEntries(newest.data);
    return { entries, first: asEntries(first.data), hasMore: (entries.at(-1)?.place ?? 1) > 1 };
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

export type Submission = { ok: true; entry: WallEntry } | { ok: false; message: string };

/** The message is online as soon as this succeeds. Its place is known with the next fetchWall(). */
export async function submitEntry(name: string, message: string): Promise<Submission> {
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase
      .from('guestbook_entries')
      .insert({ name, message })
      .select('id, name, message, created_at')
      .single();
    return error ? { ok: false, message: submitErrorMessage(error) } : { ok: true, entry: { ...data, place: null } };
  } catch {
    return { ok: false, message: submitErrorMessage({}) };
  }
}

/** A new name for every call: a channel that is still hanging up must not be reused. */
let calls = 0;
/** "Subscribed" then means that the database is really being listened to, not only that the line is open. */
const CHANNEL = { config: { postgres_changes_options: { wait: true } } };

/**
 * Calls `onChange` when a message is added or deleted, and `onLive` with the state of the connection.
 * The database checks the same row level security for every listener. Returns a function that hangs up.
 */
export function watchWall(onChange: () => void, onLive: (live: boolean) => void): () => void {
  let stopped = false;
  let hangUp = () => {};
  void getSupabase()
    .then((supabase) => {
      if (stopped) return;
      const channel = supabase
        .channel(`guestbook-${++calls}`, CHANNEL)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'guestbook_entries' }, () => onChange())
        .subscribe((status) => !stopped && onLive(status === 'SUBSCRIBED'));
      hangUp = () => void supabase.removeChannel(channel);
    })
    .catch(() => {}); // without it, the page still refreshes by itself (useWall)
  return () => {
    stopped = true;
    hangUp();
  };
}

export const { pageSize } = wedding.guestbook;
