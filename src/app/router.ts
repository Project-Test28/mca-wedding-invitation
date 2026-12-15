export type Route = 'invitation' | 'admin' | 'set-password' | 'not-found';

/** Three addresses only, so a routing library would be dead weight. Trailing slashes are ignored. */
export function matchRoute(pathname: string, base: string): Route {
  const root = base.replace(/\/+$/, '');
  if (pathname !== root && !pathname.startsWith(`${root}/`)) return 'not-found';
  const path = pathname.slice(root.length).replace(/^\/+|\/+$/g, '');
  if (path === '' || path === 'index.html') return 'invitation';
  if (path === 'admin') return 'admin';
  if (path === 'admin/set-password') return 'set-password';
  return 'not-found';
}
