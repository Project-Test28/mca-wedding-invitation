export interface SupabaseEnv {
  url: string;
  key: string;
}

/** Returns null when the project is not connected, so the UI can say so instead of pretending. */
export function readSupabaseEnv(url: string | undefined, key: string | undefined): SupabaseEnv | null {
  const cleanUrl = url?.trim().replace(/\/+$/, '') ?? '';
  const cleanKey = key?.trim() ?? '';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cleanUrl)) return null;
  if (!cleanKey.startsWith('sb_publishable_')) return null;
  return { url: cleanUrl, key: cleanKey };
}

export const supabaseEnv = readSupabaseEnv(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

export const BASE = import.meta.env.BASE_URL;

const inBrowser = typeof window !== 'undefined'; // false while the opening screen is prerendered

/** Absolute address of the invitation as the visitor is actually seeing it. */
export const siteUrl = () => (inBrowser ? `${window.location.origin}${BASE}` : BASE);

/** ?intro=0 skips the opening screen. For tests and development only. */
export const skipIntro = () => inBrowser && new URLSearchParams(window.location.search).get('intro') === '0';
